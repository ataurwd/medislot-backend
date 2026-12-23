import { Filter } from 'mongodb';
import { getDB } from '../../config/database';
import {
  AppointmentDocument,
  AppointmentStatus,
  DoctorSlotDocument,
} from '../../types/domain.types';
import { UserDocument, UserRole } from '../../types/user.types';
import { AppError } from '../../utils/AppError';
import { buildMeta, getPagination, toObjectId } from '../../utils/helpers';
import { notify } from '../notifications/notifications.service';

type Actor = { userId: string; role: UserRole };

const appointmentsCollection = () => getDB().collection<AppointmentDocument>('appointments');
const slotsCollection = () => getDB().collection<DoctorSlotDocument>('doctor_slots');

/**
 * Which appointments can this user see?
 * - patient -> only their own
 * - doctor  -> only the ones assigned to them
 * - admin   -> all (empty filter)
 */
function visibleTo(actor: Actor): Filter<AppointmentDocument> {
  if (actor.role === 'patient') return { patientId: toObjectId(actor.userId) };
  if (actor.role === 'doctor') return { doctorId: toObjectId(actor.userId) };
  return {};
}

/** Makes a slot bookable again (used when an appointment is rejected or cancelled). */
async function releaseSlot(slotId: AppointmentDocument['slotId']) {
  await slotsCollection().updateOne(
    { _id: slotId },
    { $set: { status: 'Available', updatedAt: new Date() } }
  );
}

/** Name for notification text. Never throws, so a lookup problem can't fail the main action. */
async function getUserName(userId: AppointmentDocument['patientId']): Promise<string> {
  try {
    const user = await getDB()
      .collection<UserDocument>('users')
      .findOne({ _id: userId }, { projection: { name: 1 } });
    return user?.name || 'A user';
  } catch {
    return 'A user';
  }
}

/** "Tariq Rahman" -> "Dr. Tariq Rahman"; names that already start with "Dr" are left as they are. */
function withDoctorTitle(name: string): string {
  return /^dr\.?\s/i.test(name) ? name : `Dr. ${name}`;
}

/** "14:30" -> "02:30 PM" (same 12-hour format the frontend shows). */
function formatTime12h(time: string): string {
  const [hourText, minutes] = time.split(':');
  const hour = Number(hourText);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(hour12).padStart(2, '0')}:${minutes} ${suffix}`;
}

/** "2026-12-24 at 02:30 PM" — used in notification text. */
function when(appointment: AppointmentDocument): string {
  return `${appointment.date} at ${formatTime12h(appointment.startAt)}`;
}

/** What the patient is told when the doctor changes an appointment's status. */
const PATIENT_STATUS_TEXT: Record<'Approved' | 'Rejected' | 'Completed', { title: string; verb: string }> = {
  Approved: { title: 'Appointment approved', verb: 'approved' },
  Rejected: { title: 'Appointment rejected', verb: 'rejected' },
  Completed: { title: 'Appointment completed', verb: 'marked as completed' },
};

/**
 * Patient books a slot.
 * 1. Check the doctor exists and is verified.
 * 2. Mark the slot as "Booked" — but ONLY if it is still "Available".
 *    This single atomic update stops two patients booking the same slot at the same time.
 * 3. Create the appointment with status "Pending" (doctor must approve it).
 */
export async function bookAppointment(
  patientId: string,
  input: { doctorId: string; slotId: string; patientName: string; patientPhone: string; reason?: string }
): Promise<AppointmentDocument> {
  const doctorId = toObjectId(input.doctorId, 'doctor ID');
  const slotId = toObjectId(input.slotId, 'slot ID');

  const doctor = await getDB().collection<UserDocument>('users').findOne({
    _id: doctorId,
    role: 'doctor',
    status: 'active',
    'doctorProfile.verificationStatus': 'verified',
  });

  if (!doctor) {
    throw new AppError('Verified doctor not found', 404);
  }

  const now = new Date();
  const slot = await slotsCollection().findOneAndUpdate(
    { _id: slotId, doctorId, status: 'Available' },
    { $set: { status: 'Booked', updatedAt: now } },
    { returnDocument: 'after' }
  );

  if (!slot) {
    throw new AppError('Selected time slot is no longer available', 409);
  }

  const appointment: AppointmentDocument = {
    patientId: toObjectId(patientId),
    doctorId,
    slotId,
    date: slot.date,
    startAt: slot.startAt,
    endAt: slot.endAt,
    patientName: input.patientName.trim(),
    patientPhone: input.patientPhone.trim(),
    reason: input.reason?.trim() || undefined,
    status: 'Pending',
    createdAt: now,
    updatedAt: now,
  };

  let saved: AppointmentDocument;
  try {
    const result = await appointmentsCollection().insertOne(appointment);
    saved = { ...appointment, _id: result.insertedId };
  } catch (error) {
    // Saving failed -> give the slot back so it isn't stuck as "Booked"
    await releaseSlot(slotId);
    throw error;
  }

  await notify({
    userId: doctorId,
    type: 'appointment_requested',
    title: 'New appointment request',
    message: `${saved.patientName} (${saved.patientPhone}) requested an appointment on ${when(saved)}.`,
    link: '/doctor/appointments',
  });

  return saved;
}

/** Paginated list of appointments, with doctor & patient names joined in. */
export async function listAppointments(
  actor: Actor,
  options: { status?: AppointmentStatus; page?: unknown; limit?: unknown } = {}
) {
  const { page, limit, skip } = getPagination(options.page, options.limit, 10);

  const filter = visibleTo(actor);
  if (options.status) {
    filter.status = options.status;
  }

  const [data, total] = await Promise.all([
    appointmentsCollection()
      .aggregate([
        { $match: filter },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        // $lookup = SQL "JOIN": fetch the doctor and patient documents from "users"
        { $lookup: { from: 'users', localField: 'doctorId', foreignField: '_id', as: 'doctor' } },
        { $lookup: { from: 'users', localField: 'patientId', foreignField: '_id', as: 'patient' } },
        // $lookup returns an array, so take the first element's fields
        {
          $addFields: {
            doctorName: { $first: '$doctor.name' },
            doctorSpecialty: { $first: '$doctor.doctorProfile.specialization' },
            // Name typed at booking time; older appointments fall back to the account name
            patientName: { $ifNull: ['$patientName', { $first: '$patient.name' }] },
            patientEmail: { $first: '$patient.email' },
          },
        },
        // Don't send the full user documents (they contain password hashes)
        { $project: { doctor: 0, patient: 0 } },
      ])
      .toArray(),
    appointmentsCollection().countDocuments(filter),
  ]);

  return { data, meta: buildMeta(total, page, limit) };
}

/** Counts appointments per status for the dashboard cards. */
export async function getAppointmentStats(actor: Actor) {
  const grouped = await appointmentsCollection()
    .aggregate<{ _id: AppointmentStatus; count: number }>([
      { $match: visibleTo(actor) },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ])
    .toArray();

  const counts = { total: 0, pending: 0, approved: 0, rejected: 0, completed: 0, cancelled: 0 };

  for (const item of grouped) {
    const key = item._id.toLowerCase() as keyof typeof counts;
    counts[key] = item.count;
    counts.total += item.count;
  }

  return counts;
}

/**
 * Allowed status changes for a doctor:
 *   Pending  -> Approved or Rejected
 *   Approved -> Completed
 * Anything else is not allowed.
 */
const ALLOWED_DOCTOR_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  Pending: ['Approved', 'Rejected'],
  Approved: ['Completed'],
  Rejected: [],
  Completed: [],
  Cancelled: [],
};

/** Doctor approves / rejects / completes one of their appointments. */
export async function updateAppointmentStatus(
  appointmentId: string,
  doctorId: string,
  nextStatus: 'Approved' | 'Rejected' | 'Completed'
): Promise<AppointmentDocument> {
  const existing = await appointmentsCollection().findOne({
    _id: toObjectId(appointmentId, 'appointment ID'),
  });

  if (!existing) {
    throw new AppError('Appointment not found', 404);
  }

  if (existing.doctorId.toString() !== doctorId) {
    throw new AppError('You can only update your own assigned appointments', 403);
  }

  if (!ALLOWED_DOCTOR_TRANSITIONS[existing.status].includes(nextStatus)) {
    throw new AppError(`Cannot change appointment from ${existing.status} to ${nextStatus}`, 400);
  }

  const updated = await appointmentsCollection().findOneAndUpdate(
    { _id: existing._id },
    { $set: { status: nextStatus, updatedAt: new Date() } },
    { returnDocument: 'after' }
  );

  // Rejected -> the slot becomes free for other patients
  if (nextStatus === 'Rejected') {
    await releaseSlot(existing.slotId);
  }

  const text = PATIENT_STATUS_TEXT[nextStatus];
  await notify({
    userId: existing.patientId,
    type: 'appointment_status',
    title: text.title,
    message: `${withDoctorTitle(await getUserName(existing.doctorId))} ${text.verb} your appointment on ${when(existing)}.`,
    link: '/patient/appointments',
  });

  return updated!;
}

/** Patient cancels their own Pending/Approved appointment. The slot becomes free again. */
export async function cancelAppointment(
  appointmentId: string,
  patientId: string
): Promise<AppointmentDocument> {
  const existing = await appointmentsCollection().findOne({
    _id: toObjectId(appointmentId, 'appointment ID'),
  });

  if (!existing) {
    throw new AppError('Appointment not found', 404);
  }

  if (existing.patientId.toString() !== patientId) {
    throw new AppError('You can only cancel your own appointments', 403);
  }

  if (existing.status !== 'Pending' && existing.status !== 'Approved') {
    throw new AppError(`Cannot cancel an appointment that is already ${existing.status}`, 400);
  }

  const updated = await appointmentsCollection().findOneAndUpdate(
    { _id: existing._id },
    { $set: { status: 'Cancelled', updatedAt: new Date() } },
    { returnDocument: 'after' }
  );

  await releaseSlot(existing.slotId);

  await notify({
    userId: existing.doctorId,
    type: 'appointment_cancelled',
    title: 'Appointment cancelled',
    // Prefer the name typed at booking time (older appointments don't have it)
    message: `${existing.patientName || (await getUserName(existing.patientId))} cancelled the appointment on ${when(existing)}.`,
    link: '/doctor/appointments',
  });

  return updated!;
}
