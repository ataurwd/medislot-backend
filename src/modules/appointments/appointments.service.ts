import { Filter, ObjectId } from 'mongodb';
import { getDB } from '../../config/database';
import {
  AppointmentDocument,
  AppointmentStatus,
  DoctorSlotDocument,
} from '../../types/domain.types';
import { UserDocument, UserRole } from '../../types/user.types';
import { AppError } from '../../utils/AppError';

export async function bookAppointment(
  patientId: string,
  input: { doctorId: string; slotId: string; reason?: string }
): Promise<AppointmentDocument> {
  if (!ObjectId.isValid(patientId) || !ObjectId.isValid(input.doctorId) || !ObjectId.isValid(input.slotId)) {
    throw new AppError('Invalid identifier provided', 400);
  }

  const db = getDB();
  const doctorObjId = new ObjectId(input.doctorId);
  const slotObjId = new ObjectId(input.slotId);
  const patientObjId = new ObjectId(patientId);

  const doctor = await db.collection<UserDocument>('users').findOne({
    _id: doctorObjId,
    role: 'doctor',
    status: 'active',
    'doctorProfile.verificationStatus': 'verified',
  });

  if (!doctor) {
    throw new AppError('Verified doctor not found', 404);
  }

  const now = new Date();
  const slots = db.collection<DoctorSlotDocument>('doctor_slots');

  // Atomic slot claim prevents concurrent double-booking
  const claimedSlot = await slots.findOneAndUpdate(
    { _id: slotObjId, doctorId: doctorObjId, status: 'Available' },
    { $set: { status: 'Booked', updatedAt: now } },
    { returnDocument: 'after' }
  );

  if (!claimedSlot) {
    throw new AppError('Selected time slot is no longer available', 409);
  }

  const appointmentDoc: AppointmentDocument = {
    patientId: patientObjId,
    doctorId: doctorObjId,
    slotId: slotObjId,
    date: claimedSlot.date,
    startAt: claimedSlot.startAt,
    endAt: claimedSlot.endAt,
    reason: input.reason?.trim() || undefined,
    status: 'Pending',
    createdAt: now,
    updatedAt: now,
  };

  try {
    const result = await db
      .collection<AppointmentDocument>('appointments')
      .insertOne(appointmentDoc);
    return { ...appointmentDoc, _id: result.insertedId };
  } catch (error) {
    // Compensating release if appointment persistence fails
    await slots.updateOne(
      { _id: slotObjId },
      { $set: { status: 'Available', updatedAt: new Date() } }
    );
    throw error;
  }
}

export async function listAppointments(
  actor: { userId: string; role: UserRole },
  options: { status?: AppointmentStatus; page?: number; limit?: number } = {}
) {
  const db = getDB();
  const appointments = db.collection<AppointmentDocument>('appointments');

  const page = Math.max(1, Number(options.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(options.limit) || 10));
  const skip = (page - 1) * limit;

  const filter: Filter<AppointmentDocument> = {};
  if (actor.role === 'patient') {
    filter.patientId = new ObjectId(actor.userId);
  } else if (actor.role === 'doctor') {
    filter.doctorId = new ObjectId(actor.userId);
  }

  if (options.status) {
    filter.status = options.status;
  }

  const [docs, total] = await Promise.all([
    appointments
      .aggregate([
        { $match: filter },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: 'users',
            localField: 'doctorId',
            foreignField: '_id',
            as: 'doctor',
          },
        },
        {
          $lookup: {
            from: 'users',
            localField: 'patientId',
            foreignField: '_id',
            as: 'patient',
          },
        },
        {
          $project: {
            _id: 1,
            patientId: 1,
            doctorId: 1,
            slotId: 1,
            date: 1,
            startAt: 1,
            endAt: 1,
            reason: 1,
            status: 1,
            createdAt: 1,
            updatedAt: 1,
            doctorName: { $arrayElemAt: ['$doctor.name', 0] },
            doctorSpecialty: { $arrayElemAt: ['$doctor.doctorProfile.specialization', 0] },
            patientName: { $arrayElemAt: ['$patient.name', 0] },
            patientEmail: { $arrayElemAt: ['$patient.email', 0] },
          },
        },
      ])
      .toArray(),
    appointments.countDocuments(filter),
  ]);

  return {
    data: docs,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getAppointmentStats(actor: { userId: string; role: UserRole }) {
  const db = getDB();
  const filter: Filter<AppointmentDocument> = {};

  if (actor.role === 'patient') {
    filter.patientId = new ObjectId(actor.userId);
  } else if (actor.role === 'doctor') {
    filter.doctorId = new ObjectId(actor.userId);
  }

  const grouped = await db
    .collection<AppointmentDocument>('appointments')
    .aggregate<{ _id: AppointmentStatus; count: number }>([
      { $match: filter },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ])
    .toArray();

  const counts = {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    completed: 0,
    cancelled: 0,
  };

  for (const item of grouped) {
    counts.total += item.count;
    const key = item._id.toLowerCase() as keyof typeof counts;
    if (key in counts) {
      counts[key] = item.count;
    }
  }

  return counts;
}

const ALLOWED_DOCTOR_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  Pending: ['Approved', 'Rejected'],
  Approved: ['Completed'],
  Rejected: [],
  Completed: [],
  Cancelled: [],
};

export async function updateAppointmentStatus(
  appointmentId: string,
  doctorId: string,
  nextStatus: 'Approved' | 'Rejected' | 'Completed'
): Promise<AppointmentDocument> {
  if (!ObjectId.isValid(appointmentId)) {
    throw new AppError('Invalid appointment ID', 400);
  }

  const db = getDB();
  const appointments = db.collection<AppointmentDocument>('appointments');
  const existing = await appointments.findOne({ _id: new ObjectId(appointmentId) });

  if (!existing) {
    throw new AppError('Appointment not found', 404);
  }

  if (existing.doctorId.toString() !== doctorId) {
    throw new AppError('You can only update your own assigned appointments', 403);
  }

  const allowedNext = ALLOWED_DOCTOR_TRANSITIONS[existing.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new AppError(
      `Cannot transition appointment from ${existing.status} to ${nextStatus}`,
      400
    );
  }

  const updated = await appointments.findOneAndUpdate(
    { _id: existing._id },
    { $set: { status: nextStatus, updatedAt: new Date() } },
    { returnDocument: 'after' }
  );

  if (nextStatus === 'Rejected') {
    await db
      .collection<DoctorSlotDocument>('doctor_slots')
      .updateOne(
        { _id: existing.slotId },
        { $set: { status: 'Available', updatedAt: new Date() } }
      );
  }

  return updated!;
}

export async function cancelAppointment(
  appointmentId: string,
  patientId: string
): Promise<AppointmentDocument> {
  if (!ObjectId.isValid(appointmentId)) {
    throw new AppError('Invalid appointment ID', 400);
  }

  const db = getDB();
  const appointments = db.collection<AppointmentDocument>('appointments');
  const existing = await appointments.findOne({ _id: new ObjectId(appointmentId) });

  if (!existing) {
    throw new AppError('Appointment not found', 404);
  }

  if (existing.patientId.toString() !== patientId) {
    throw new AppError('You can only cancel your own appointments', 403);
  }

  if (existing.status !== 'Pending' && existing.status !== 'Approved') {
    throw new AppError(`Cannot cancel an appointment that is already ${existing.status}`, 400);
  }

  const updated = await appointments.findOneAndUpdate(
    { _id: existing._id },
    { $set: { status: 'Cancelled', updatedAt: new Date() } },
    { returnDocument: 'after' }
  );

  await db
    .collection<DoctorSlotDocument>('doctor_slots')
    .updateOne(
      { _id: existing.slotId },
      { $set: { status: 'Available', updatedAt: new Date() } }
    );

  return updated!;
}
