import { getDB } from '../../config/database';
import { SafeUser, UserDocument } from '../../types/user.types';
import { AppError } from '../../utils/AppError';
import { toObjectId } from '../../utils/helpers';
import { toSafeUser } from '../auth/auth.service';

// Reading the profile is the same as /auth/me, so we reuse that function.
export { getCurrentUser as getUserProfile } from '../auth/auth.service';

/** Updates the logged-in user's name and/or avatar. */
export async function updateUserProfile(
  userId: string,
  payload: { name?: string; avatar?: string }
): Promise<SafeUser> {
  const updates: Partial<UserDocument> = { updatedAt: new Date() };

  if (payload.name !== undefined) updates.name = payload.name;
  if (payload.avatar !== undefined) updates.avatar = payload.avatar || undefined;

  const updated = await getDB()
    .collection<UserDocument>('users')
    .findOneAndUpdate(
      { _id: toObjectId(userId, 'user') },
      { $set: updates },
      { returnDocument: 'after' }
    );

  if (!updated) {
    throw new AppError('User not found', 404);
  }

  return toSafeUser(updated);
}
