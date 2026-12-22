import bcrypt from 'bcrypt';
import { Filter, ObjectId, Sort } from 'mongodb';
import { getDB } from '../../config/database';
import { DoctorSlotDocument } from '../../types/domain.types';
import { SafeUser, UserDocument, UserRole } from '../../types/user.types';
import { AppError } from '../../utils/AppError';
import { toSafeUser } from '../auth/auth.service';

export interface ListDoctorsQuery {
  search?: string;
  specialty?: string;
  sort?: string;
  page?: number;
  limit?: number;
  includeAll?: boolean;
}

export async function listDoctors(query: ListDoctorsQuery) {
  const db = getDB();
  const users = db.collection<UserDocument>('users');

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 9));
  const skip = (page - 1) * limit;

  const filter: Filter<UserDocument> = {
    role: 'doctor',
  };

  if (!query.includeAll) {
    filter.status = 'active';
    filter['doctorProfile.verificationStatus'] = 'verified';
  }

  if (query.specialty) {
    filter['doctorProfile.specialization'] = query.specialty;
  }

  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = { $regex: escaped, $options: 'i' };
    filter.$or = [
      { name: regex },
      { 'doctorProfile.specialization': regex },
      { 'doctorProfile.qualification': regex },
      { 'doctorProfile.bio': regex },
    ];
  }

  const sortOrder: Sort =
    query.sort === 'experience'
      ? { 'doctorProfile.experience': -1, createdAt: -1 }
      : { createdAt: -1 };

  const [docs, total] = await Promise.all([
    users.find(filter).sort(sortOrder).skip(skip).limit(limit).toArray(),
    users.countDocuments(filter),
  ]);

  return {
    data: docs.map(toSafeUser),
    meta: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getDoctorById(id: string): Promise<{
  doctor: SafeUser;
  slots: DoctorSlotDocument[];
}> {
  if (!ObjectId.isValid(id)) {
    throw new AppError('Invalid doctor ID', 400);
  }

  const db = getDB();
  const doctor = await db.collection<UserDocument>('users').findOne({
    _id: new ObjectId(id),
    role: 'doctor',
    status: 'active',
  });

  if (!doctor) {
    throw new AppError('Doctor not found', 404);
  }

  const slots = await db
    .collection<DoctorSlotDocument>('doctor_slots')
    .find({ doctorId: doctor._id, status: 'Available' })
    .sort({ date: 1, startAt: 1 })
    .toArray();

  return {
    doctor: toSafeUser(doctor),
    slots,
  };
}

export async function createDoctor(input: {
  name: string;
  email: string;
  password: string;
  doctorProfile: NonNullable<UserDocument['doctorProfile']>;
}): Promise<SafeUser> {
  const db = getDB();
  const users = db.collection<UserDocument>('users');

  const existing = await users.findOne({ email: input.email });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const now = new Date();
  const doc: UserDocument = {
    name: input.name,
    email: input.email,
    passwordHash,
    role: 'doctor',
    status: 'active',
    doctorProfile: input.doctorProfile,
    createdAt: now,
    updatedAt: now,
  };

  const result = await users.insertOne(doc);
  return toSafeUser({ ...doc, _id: result.insertedId });
}

export async function updateDoctor(
  id: string,
  actor: { userId: string; role: UserRole },
  payload: {
    name?: string;
    avatar?: string;
    doctorProfile?: Partial<NonNullable<UserDocument['doctorProfile']>>;
  }
): Promise<SafeUser> {
  if (!ObjectId.isValid(id)) {
    throw new AppError('Invalid doctor ID', 400);
  }

  if (actor.role !== 'admin' && actor.userId !== id) {
    throw new AppError('You do not have permission to update this doctor profile', 403);
  }

  const db = getDB();
  const users = db.collection<UserDocument>('users');
  const existing = await users.findOne({ _id: new ObjectId(id), role: 'doctor' });

  if (!existing) {
    throw new AppError('Doctor not found', 404);
  }

  const nextProfile = {
    ...(existing.doctorProfile || {
      specialization: 'General Care',
      qualification: 'MBBS',
      experience: 0,
      bio: '',
      verificationStatus: 'pending' as const,
    }),
    ...(payload.doctorProfile || {}),
  };

  // Only admins may change verificationStatus
  if (actor.role !== 'admin' && existing.doctorProfile) {
    nextProfile.verificationStatus = existing.doctorProfile.verificationStatus;
  }

  const updates: Partial<UserDocument> = {
    doctorProfile: nextProfile,
    updatedAt: new Date(),
  };

  if (payload.name !== undefined) {
    updates.name = payload.name;
  }
  if (payload.avatar !== undefined) {
    updates.avatar = payload.avatar || undefined;
  }

  const updated = await users.findOneAndUpdate(
    { _id: existing._id },
    { $set: updates },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError('Doctor not found', 404);
  }

  return toSafeUser(updated);
}

export async function deactivateDoctor(id: string): Promise<void> {
  if (!ObjectId.isValid(id)) {
    throw new AppError('Invalid doctor ID', 400);
  }

  const db = getDB();
  const result = await db
    .collection<UserDocument>('users')
    .updateOne(
      { _id: new ObjectId(id), role: 'doctor' },
      { $set: { status: 'blocked', updatedAt: new Date() } }
    );

  if (result.matchedCount === 0) {
    throw new AppError('Doctor not found', 404);
  }
}

export async function getDoctorPatients(doctorId: string) {
  if (!ObjectId.isValid(doctorId)) {
    throw new AppError('Invalid doctor ID', 400);
  }

  const db = getDB();
  const patients = await db
    .collection('appointments')
    .aggregate([
      { $match: { doctorId: new ObjectId(doctorId) } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: '$patientId',
          totalAppointments: { $sum: 1 },
          lastVisitDate: { $first: '$date' },
          lastStatus: { $first: '$status' },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'patient',
        },
      },
      {
        $project: {
          _id: 1,
          totalAppointments: 1,
          lastVisitDate: 1,
          lastStatus: 1,
          name: { $arrayElemAt: ['$patient.name', 0] },
          email: { $arrayElemAt: ['$patient.email', 0] },
          avatar: { $arrayElemAt: ['$patient.avatar', 0] },
        },
      },
    ])
    .toArray();

  return patients;
}
