import { NextFunction, Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import { getDB } from '../config/database';
import { UserDocument } from '../types/user.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../utils/jwt';

/**
 * Verifies the JWT from the HttpOnly cookie (or Bearer header) and attaches req.user.
 */
export function verifyToken(req: Request, _res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  const token = cookieToken || bearerToken;

  if (!token) {
    next(new AppError('Authentication required', 401));
    return;
  }

  try {
    const decoded = verifyAuthToken(token);
    req.user = {
      userId: decoded.userId,
      role: decoded.role,
    };
    next();
  } catch {
    next(new AppError('Invalid or expired authentication token', 401));
  }
}

/**
 * Ensures the authenticated user exists in the database and is not blocked.
 */
export const verifyActiveUser = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user?.userId) {
      throw new AppError('Authentication required', 401);
    }

    if (!ObjectId.isValid(req.user.userId)) {
      throw new AppError('Invalid user identifier', 401);
    }

    const db = getDB();
    const user = await db
      .collection<UserDocument>('users')
      .findOne({ _id: new ObjectId(req.user.userId) });

    if (!user) {
      throw new AppError('User account no longer exists', 401);
    }

    if (user.status === 'blocked') {
      throw new AppError('Your account has been blocked. Contact an administrator.', 403);
    }

    req.user.role = user.role;
    next();
  }
);
