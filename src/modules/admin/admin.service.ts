import { Filter } from 'mongodb';
import { getDB } from '../../config/database';
import { AppointmentDocument, AppointmentStatus } from '../../types/domain.types';
import { SafeUser, UserDocument, UserRole, UserStatus } from '../../types/user.types';
import { AppError } from '../../utils/AppError';
import { buildMeta, escapeRegex, getPagination, toObjectId } from '../../utils/helpers';
import * as appointmentsService from '../appointments/appointments.service';
import { toSafeUser } from '../auth/auth.service';
import { DEFAULT_DOCTOR_PROFILE } from '../doctors/doctors.service';
import { notify } from '../notifications/notifications.service';

const usersCollection = () => getDB().collection<UserDocument>('users');

/** Numbers for the admin dashboard. All counts run in parallel with Promise.all. */
export async function getPlatformStats() {
  const users = usersCollection();
  const appointments = getDB().collection<AppointmentDocument>('appointments');
  const specialties = getDB().collection('specialties');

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

/** Paginated user list with optional search (name/email), role and status filters. */
export async function listUsers(options: {
  search?: string;
  role?: UserRole;
  status?: UserStatus;
  page?: unknown;
  limit?: unknown;
}) {
  const { page, limit, skip } = getPagination(options.page, options.limit, 10);

  const filter: Filter<UserDocument> = {};
  if (options.role) filter.role = options.role;
  if (options.status) filter.status = options.status;
  if (options.search) {
    const regex = { $regex: escapeRegex(options.search), $options: 'i' };
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const [docs, total] = await Promise.all([
    usersCollection().find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    usersCollection().countDocuments(filter),
  ]);

  return { data: docs.map(toSafeUser), meta: buildMeta(total, page, limit) };
}

/** Change a user's role. When someone becomes a doctor, give them a default (unverified) profile. */
export async function updateUserRole(targetUserId: string, actorId: string, role: UserRole): Promise<SafeUser> {
  const userId = toObjectId(targetUserId, 'user ID');

  if (targetUserId === actorId && role !== 'admin') {
    throw new AppError('You cannot remove your own admin role', 400);
  }

  const existing = await usersCollection().findOne({ _id: userId });
  if (!existing) {
    throw new AppError('User not found', 404);
  }

  const updates: Partial<UserDocument> = { role, updatedAt: new Date() };
  if (role === 'doctor' && !existing.doctorProfile) {
    updates.doctorProfile = DEFAULT_DOCTOR_PROFILE;
  }

  const updated = await usersCollection().findOneAndUpdate(
    { _id: userId },
    { $set: updates },
    { returnDocument: 'after' }
  );

  if (existing.role !== role) {
    await notify({
      userId,
      type: 'account',
      title: 'Your role was changed',
      message: `An admin changed your account role from ${existing.role} to ${role}.`,
      link: `/${role}`,
    });
  }

  return toSafeUser(updated!);
}

/** Block or unblock a user. An admin can't block themselves. */
export async function updateUserStatus(targetUserId: string, actorId: string, status: UserStatus): Promise<SafeUser> {
  const userId = toObjectId(targetUserId, 'user ID');

  if (targetUserId === actorId && status === 'blocked') {
    throw new AppError('You cannot block your own account', 400);
  }

  const updated = await usersCollection().findOneAndUpdate(
    { _id: userId },
    { $set: { status, updatedAt: new Date() } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new AppError('User not found', 404);
  }

  return toSafeUser(updated);
}

/** Admin sees every appointment — we reuse the normal list with role "admin" (no filter). */
export async function listAllAppointments(options: { status?: AppointmentStatus; page?: unknown; limit?: unknown }) {
  return appointmentsService.listAppointments({ userId: '', role: 'admin' }, options);
}
