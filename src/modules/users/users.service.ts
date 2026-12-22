import { ObjectId } from 'mongodb';
import { getDB } from '../../config/database';
import { SafeUser, UserDocument } from '../../types/user.types';
import { AppError } from '../../utils/AppError';
import { toSafeUser } from '../auth/auth.service';

export async function getUserProfile(userId: string): Promise<SafeUser> {
  if (!ObjectId.isValid(userId)) {
    throw new AppError('Invalid user identifier', 400);
  }

  const db = getDB();
  const user = await db
    .collection<UserDocument>('users')
    .findOne({ _id: new ObjectId(userId) });

  if (!user) {
    throw new AppError('User not found', 404);
  }

  return toSafeUser(user);
}

export async function updateUserProfile(
  userId: string,
  payload: { name?: string; avatar?: string }
): Promise<SafeUser> {
  if (!ObjectId.isValid(userId)) {
    throw new AppError('Invalid user identifier', 400);
  }

  const updates: Partial<UserDocument> = {
    updatedAt: new Date(),
  };

  if (payload.name !== undefined) {
    updates.name = payload.name;
  }
  if (payload.avatar !== undefined) {
    updates.avatar = payload.avatar || undefined;
  }

  const db = getDB();
  const updated = await db
    .collection<UserDocument>('users')
    .findOneAndUpdate(
      { _id: new ObjectId(userId) },
      { $set: updates },
      { returnDocument: 'after' }
    );

  if (!updated) {
    throw new AppError('User not found', 404);
  }

  return toSafeUser(updated);
}
