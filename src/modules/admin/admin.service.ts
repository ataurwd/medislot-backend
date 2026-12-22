import { Filter, ObjectId } from 'mongodb';
import { getDB } from '../../config/database';
import { AppointmentDocument, AppointmentStatus } from '../../types/domain.types';
import { SafeUser, UserDocument, UserRole, UserStatus } from '../../types/user.types';
import { AppError } from '../../utils/AppError';
import * as appointmentsService from '../appointments/appointments.service';
import { toSafeUser } from '../auth/auth.service';

export async function getPlatformStats() {
  const db = getDB();
  const users = db.collection<UserDocument>('users');
  const appointments = db.collection<AppointmentDocument>('appointments');
  const specialties = db.collection('specialties');

  const [
    totalUsers,
    totalPatients,
    totalDoctors,
    verifiedDoctors,
    pendingDoctors,
    totalSpecialties,
    totalAppointments,
    pendingAppointments,
    approvedAppointments,
    completedAppointments,
  ] = await Promise.all([
    users.countDocuments({}),
    users.countDocuments({ role: 'patient' }),
    users.countDocuments({ role: 'doctor' }),
    users.countDocuments({ role: 'doctor', 'doctorProfile.verificationStatus': 'verified' }),
    users.countDocuments({ role: 'doctor', 'doctorProfile.verificationStatus': 'pending' }),
    specialties.countDocuments({ isActive: true }),
    appointments.countDocuments({}),
    appointments.countDocuments({ status: 'Pending' }),
    appointments.countDocuments({ status: 'Approved' }),
    appointments.countDocuments({ status: 'Completed' }),
  ]);

  return {
    totalUsers,
    totalPatients,
    totalDoctors,
    verifiedDoctors,
    pendingDoctors,
    totalSpecialties,
    totalAppointments,
    pendingAppointments,
    approvedAppointments,
    completedAppointments,
  };
}

export async function listUsers(options: {
  search?: string;
  role?: UserRole;
  status?: UserStatus;
  page?: number;
  limit?: number;
}) {
  const db = getDB();
  const users = db.collection<UserDocument>('users');

  const page = Math.max(1, Number(options.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(options.limit) || 10));
  const skip = (page - 1) * limit;

  const filter: Filter<UserDocument> = {};
  if (options.role) filter.role = options.role;
  if (options.status) filter.status = options.status;
  if (options.search) {
    const escaped = options.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = { $regex: escaped, $options: 'i' };
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const [docs, total] = await Promise.all([
    users.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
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

export async function updateUserRole(
  targetUserId: string,
  actorId: string,
  role: UserRole
): Promise<SafeUser> {
  if (!ObjectId.isValid(targetUserId)) {
    throw new AppError('Invalid user ID', 400);
  }

  if (targetUserId === actorId && role !== 'admin') {
    throw new AppError('You cannot remove your own admin role', 400);
  }

  const db = getDB();
  const users = db.collection<UserDocument>('users');
  const existing = await users.findOne({ _id: new ObjectId(targetUserId) });

  if (!existing) {
    throw new AppError('User not found', 404);
  }

  const updateSet: Partial<UserDocument> = {
    role,
    updatedAt: new Date(),
  };

  if (role === 'doctor' && !existing.doctorProfile) {
    updateSet.doctorProfile = {
      specialization: 'General Care',
      qualification: 'MBBS',
      experience: 0,
      bio: 'Profile pending completion.',
      verificationStatus: 'pending',
    };
  }

  const updated = await users.findOneAndUpdate(
    { _id: existing._id },
    { $set: updateSet },
    { returnDocument: 'after' }
  );

  return toSafeUser(updated!);
}

export async function updateUserStatus(
  targetUserId: string,
  actorId: string,
  status: UserStatus
): Promise<SafeUser> {
  if (!ObjectId.isValid(targetUserId)) {
    throw new AppError('Invalid user ID', 400);
  }

  if (targetUserId === actorId && status === 'blocked') {
    throw new AppError('You cannot block your own account', 400);
  }

  const db = getDB();
  const updated = await db
    .collection<UserDocument>('users')
    .findOneAndUpdate(
      { _id: new ObjectId(targetUserId) },
      { $set: { status, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

  if (!updated) {
    throw new AppError('User not found', 404);
  }

  return toSafeUser(updated);
}

export async function listAllAppointments(options: {
  status?: AppointmentStatus;
  page?: number;
  limit?: number;
}) {
  return appointmentsService.listAppointments({ userId: '', role: 'admin' }, options);
}
