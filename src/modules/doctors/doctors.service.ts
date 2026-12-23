import bcrypt from 'bcrypt';
import { Filter, Sort } from 'mongodb';
import { getDB } from '../../config/database';
import { DoctorSlotDocument } from '../../types/domain.types';
import { DoctorProfile, SafeUser, UserDocument, UserRole } from '../../types/user.types';
import { AppError } from '../../utils/AppError';
import { buildMeta, escapeRegex, getPagination, toObjectId } from '../../utils/helpers';
import { toSafeUser } from '../auth/auth.service';
import { notify } from '../notifications/notifications.service';

const usersCollection = () => getDB().collection<UserDocument>('users');

/** Profile used when a doctor has none yet (e.g. a patient was just promoted to doctor). */
export const DEFAULT_DOCTOR_PROFILE: DoctorProfile = {
  specialization: 'General Care',
  qualification: 'MBBS',
  experience: 0,
  bio: 'Profile pending completion.',
  verificationStatus: 'pending',
};

/**
 * Public doctor list with search, specialty filter, sort and pagination.
 * By default only active + verified doctors are shown.
 * includeAll=true (used by admin) shows every doctor.
 */
export async function listDoctors(query: {
  search?: string;
  specialty?: string;
  sort?: string;
  page?: unknown;
  limit?: unknown;
  includeAll?: boolean;
}) {
  const { page, limit, skip } = getPagination(query.page, query.limit, 9);

  const filter: Filter<UserDocument> = { role: 'doctor' };

  if (!query.includeAll) {
    filter.status = 'active';
    filter['doctorProfile.verificationStatus'] = 'verified';
  }

  if (query.specialty) {
    filter['doctorProfile.specialization'] = query.specialty;
  }

  if (query.search) {
    // case-insensitive "contains" search on several fields
    const regex = { $regex: escapeRegex(query.search), $options: 'i' };
    filter.$or = [
      { name: regex },
      { 'doctorProfile.specialization': regex },
      { 'doctorProfile.qualification': regex },
      { 'doctorProfile.bio': regex },
    ];
  }

  const sort: Sort =
    query.sort === 'experience'
      ? { 'doctorProfile.experience': -1, createdAt: -1 }
      : { createdAt: -1 };

  const [docs, total] = await Promise.all([
    usersCollection().find(filter).sort(sort).skip(skip).limit(limit).toArray(),
    usersCollection().countDocuments(filter),
  ]);

  return { data: docs.map(toSafeUser), meta: buildMeta(total, page, limit) };
}

/**
 * One doctor's public profile + their slots.
 * Booked slots are included too (status "Booked"), so patients can see they are taken.
 */
export async function getDoctorById(id: string): Promise<{ doctor: SafeUser; slots: DoctorSlotDocument[] }> {
  const doctor = await usersCollection().findOne({
    _id: toObjectId(id, 'doctor ID'),
    role: 'doctor',
    status: 'active',
  });

  if (!doctor) {
    throw new AppError('Doctor not found', 404);
  }

  const slots = await getDB()
    .collection<DoctorSlotDocument>('doctor_slots')
    .find({ doctorId: doctor._id })
    .sort({ date: 1, startAt: 1 })
    .toArray();

  return { doctor: toSafeUser(doctor), slots };
}

/** Admin creates a doctor account. */
export async function createDoctor(input: {
  name: string;
  email: string;
  password: string;
  doctorProfile: DoctorProfile;
}): Promise<SafeUser> {
  const existing = await usersCollection().findOne({ email: input.email });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const now = new Date();
  const doctor: UserDocument = {
    name: input.name,
    email: input.email,
    passwordHash: await bcrypt.hash(input.password, 10),
    role: 'doctor',
    status: 'active',
    doctorProfile: input.doctorProfile,
    createdAt: now,
    updatedAt: now,
  };

  const result = await usersCollection().insertOne(doctor);

  await notify({
    userId: result.insertedId,
    type: 'account',
    title: 'Welcome to MediSlot',
    message:
      input.doctorProfile.verificationStatus === 'verified'
        ? 'Your doctor account is ready and verified. Add your schedule so patients can book you.'
        : 'Your doctor account is ready. An admin will verify your profile soon.',
    link: '/doctor/profile',
  });

  return toSafeUser({ ...doctor, _id: result.insertedId });
}

/**
 * Update a doctor profile.
 * - A doctor can update only their own profile.
 * - An admin can update any doctor, and is the only one who can change verificationStatus.
 */
export async function updateDoctor(
  id: string,
  actor: { userId: string; role: UserRole },
  payload: { name?: string; avatar?: string; doctorProfile?: Partial<DoctorProfile> }
): Promise<SafeUser> {
  const doctorId = toObjectId(id, 'doctor ID');

  if (actor.role !== 'admin' && actor.userId !== id) {
    throw new AppError('You do not have permission to update this doctor profile', 403);
  }

  const existing = await usersCollection().findOne({ _id: doctorId, role: 'doctor' });
  if (!existing) {
    throw new AppError('Doctor not found', 404);
  }

  const oldProfile = existing.doctorProfile || DEFAULT_DOCTOR_PROFILE;
  const newProfile: DoctorProfile = { ...oldProfile, ...payload.doctorProfile };

  // A doctor must not be able to verify themselves
  if (actor.role !== 'admin') {
    newProfile.verificationStatus = oldProfile.verificationStatus;
  }

  const updates: Partial<UserDocument> = { doctorProfile: newProfile, updatedAt: new Date() };
  if (payload.name !== undefined) updates.name = payload.name;
  if (payload.avatar !== undefined) updates.avatar = payload.avatar || undefined;

  const updated = await usersCollection().findOneAndUpdate(
    { _id: doctorId },
    { $set: updates },
    { returnDocument: 'after' }
  );

  if (newProfile.verificationStatus !== oldProfile.verificationStatus) {
    const verified = newProfile.verificationStatus === 'verified';
    await notify({
      userId: doctorId,
      type: 'doctor_verification',
      title: verified ? 'Profile verified' : 'Verification removed',
      message: verified
        ? 'An admin verified your profile. Patients can now find and book you.'
        : 'An admin set your profile back to pending. Patients cannot book you until it is verified again.',
      link: '/doctor/profile',
    });
  }

  return toSafeUser(updated!);
}

/** Admin "deletes" a doctor. We block the account instead of deleting it, so old appointments keep working. */
export async function deactivateDoctor(id: string): Promise<void> {
  const result = await usersCollection().updateOne(
    { _id: toObjectId(id, 'doctor ID'), role: 'doctor' },
    { $set: { status: 'blocked', updatedAt: new Date() } }
  );

  if (result.matchedCount === 0) {
    throw new AppError('Doctor not found', 404);
  }
}

/** All patients who booked with this doctor, with visit count and last visit. */
export async function getDoctorPatients(doctorId: string) {
  return getDB()
    .collection('appointments')
    .aggregate([
      { $match: { doctorId: toObjectId(doctorId, 'doctor ID') } },
      { $sort: { createdAt: -1 } },
      // One row per patient. Because we sorted newest first, $first = latest appointment.
      {
        $group: {
          _id: '$patientId',
          totalAppointments: { $sum: 1 },
          lastVisitDate: { $first: '$date' },
          lastStatus: { $first: '$status' },
          // Latest phone number the patient gave (null for bookings made before phone was required)
          phone: { $max: '$patientPhone' },
          lastPhone: { $first: '$patientPhone' },
        },
      },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'patient' } },
      {
        $project: {
          totalAppointments: 1,
          lastVisitDate: 1,
          lastStatus: 1,
          phone: { $ifNull: ['$lastPhone', '$phone'] },
          name: { $first: '$patient.name' },
          email: { $first: '$patient.email' },
          avatar: { $first: '$patient.avatar' },
        },
      },
    ])
    .toArray();
}
