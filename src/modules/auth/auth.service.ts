import bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import { getDB } from '../../config/database';
import { env } from '../../config/env';
import { SafeUser, UserDocument } from '../../types/user.types';
import { AppError } from '../../utils/AppError';
import { toObjectId } from '../../utils/helpers';
import { signAuthToken } from '../../utils/jwt';

const SALT_ROUNDS = 10;
const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID || undefined);

const usersCollection = () => getDB().collection<UserDocument>('users');

/** Removes private fields (like passwordHash) before sending a user to the client. */
export function toSafeUser(user: UserDocument): SafeUser {
  return {
    _id: user._id!.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    avatar: user.avatar,
    doctorProfile: user.doctorProfile,
    createdAt: user.createdAt,
  };
}

/** Returns the safe user + a fresh JWT. Used after register / login / google login. */
function createSession(user: UserDocument): { user: SafeUser; token: string } {
  const token = signAuthToken({ userId: user._id!.toString(), role: user.role });
  return { user: toSafeUser(user), token };
}

/** Register: always creates a "patient". Doctors are created by an admin. */
export async function registerUser(input: { name: string; email: string; password: string }) {
  const existing = await usersCollection().findOne({ email: input.email });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const now = new Date();
  const newUser: UserDocument = {
    name: input.name,
    email: input.email,
    passwordHash: await bcrypt.hash(input.password, SALT_ROUNDS),
    role: 'patient',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const result = await usersCollection().insertOne(newUser);
  return createSession({ ...newUser, _id: result.insertedId });
}

/** Login: find user by email, compare password with the bcrypt hash. */
export async function loginUser(input: { email: string; password: string }) {
  const user = await usersCollection().findOne({ email: input.email });

  // Same message for "no user" and "wrong password", so attackers can't guess which emails exist
  if (!user || !user.passwordHash) {
    throw new AppError('Invalid email or password', 401);
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  if (user.status === 'blocked') {
    throw new AppError('Your account has been blocked. Contact an administrator.', 403);
  }

  return createSession(user);
}

/**
 * Google login: verify the Google ID token, then
 * - if the user already exists -> log them in (and link their googleId)
 * - otherwise                  -> create a new patient account
 */
export async function loginWithGoogle(idToken: string) {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError('Google OAuth is not configured on the server', 503);
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_ID });
    payload = ticket.getPayload();
  } catch {
    throw new AppError('Invalid Google ID token', 401);
  }

  if (!payload?.email || !payload.sub) {
    throw new AppError('Google account email is required', 400);
  }

  const email = payload.email.toLowerCase();
  const googleId = payload.sub;
  const existing = await usersCollection().findOne({ $or: [{ googleId }, { email }] });

  if (existing) {
    if (existing.status === 'blocked') {
      throw new AppError('Your account has been blocked. Contact an administrator.', 403);
    }

    if (!existing.googleId) {
      const avatar = existing.avatar || payload.picture;
      await usersCollection().updateOne(
        { _id: existing._id },
        { $set: { googleId, avatar, updatedAt: new Date() } }
      );
      return createSession({ ...existing, googleId, avatar });
    }

    return createSession(existing);
  }

  const now = new Date();
  const newUser: UserDocument = {
    name: payload.name || email.split('@')[0],
    email,
    googleId,
    avatar: payload.picture,
    role: 'patient',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const result = await usersCollection().insertOne(newUser);
  return createSession({ ...newUser, _id: result.insertedId });
}

/** Returns the logged-in user's profile. */
export async function getCurrentUser(userId: string): Promise<SafeUser> {
  const user = await usersCollection().findOne({ _id: toObjectId(userId, 'user') });

  if (!user) {
    throw new AppError('User not found', 404);
  }

  return toSafeUser(user);
}
