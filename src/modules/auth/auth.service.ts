import bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import { ObjectId } from 'mongodb';
import { getDB } from '../../config/database';
import { env } from '../../config/env';
import { SafeUser, UserDocument } from '../../types/user.types';
import { AppError } from '../../utils/AppError';
import { signAuthToken } from '../../utils/jwt';

const SALT_ROUNDS = 10;
const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID || undefined);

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

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: SafeUser; token: string }> {
  const db = getDB();
  const users = db.collection<UserDocument>('users');

  const existing = await users.findOne({ email: input.email });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
  const now = new Date();

  const newUser: UserDocument = {
    name: input.name,
    email: input.email,
    passwordHash,
    role: 'patient',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const result = await users.insertOne(newUser);
  const created = { ...newUser, _id: result.insertedId };
  const token = signAuthToken({
    userId: result.insertedId.toString(),
    role: created.role,
  });

  return { user: toSafeUser(created), token };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ user: SafeUser; token: string }> {
  const db = getDB();
  const users = db.collection<UserDocument>('users');

  const user = await users.findOne({ email: input.email });
  if (!user || !user.passwordHash) {
    throw new AppError('Invalid email or password', 401);
  }

  if (user.status === 'blocked') {
    throw new AppError('Your account has been blocked. Contact an administrator.', 403);
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = signAuthToken({
    userId: user._id!.toString(),
    role: user.role,
  });

  return { user: toSafeUser(user), token };
}

export async function loginWithGoogle(idToken: string): Promise<{ user: SafeUser; token: string }> {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError('Google OAuth is not configured on the server', 503);
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch {
    throw new AppError('Invalid Google ID token', 401);
  }

  if (!payload || !payload.email || !payload.sub) {
    throw new AppError('Google account email is required', 400);
  }

  const email = payload.email.toLowerCase();
  const googleId = payload.sub;
  const db = getDB();
  const users = db.collection<UserDocument>('users');

  let user = await users.findOne({ $or: [{ googleId }, { email }] });

  if (user) {
    if (user.status === 'blocked') {
      throw new AppError('Your account has been blocked. Contact an administrator.', 403);
    }

    if (!user.googleId) {
      await users.updateOne(
        { _id: user._id },
        {
          $set: {
            googleId,
            avatar: user.avatar || payload.picture,
            updatedAt: new Date(),
          },
        }
      );
      user = { ...user, googleId, avatar: user.avatar || payload.picture };
    }
  } else {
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

    const result = await users.insertOne(newUser);
    user = { ...newUser, _id: result.insertedId };
  }

  const token = signAuthToken({
    userId: user._id!.toString(),
    role: user.role,
  });

  return { user: toSafeUser(user), token };
}

export async function getCurrentUser(userId: string): Promise<SafeUser> {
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
