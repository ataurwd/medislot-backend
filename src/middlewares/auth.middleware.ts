import { NextFunction, Request, Response } from 'express';
import { getDB } from '../config/database';
import { UserDocument } from '../types/user.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { toObjectId } from '../utils/helpers';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../utils/jwt';

/**
 * Step 1 of auth: read the JWT and put { userId, role } on req.user.
 * The token comes from the httpOnly cookie, or from an "Authorization: Bearer <token>" header.
 */
export function verifyToken(req: Request, _res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  const token = cookieToken || bearerToken;

  if (!token) {
    return next(new AppError('Authentication required', 401));
  }

  try {
    const decoded = verifyAuthToken(token);
    req.user = { userId: decoded.userId, role: decoded.role };
    next();
  } catch {
    next(new AppError('Invalid or expired authentication token', 401));
  }
}

/**
 * Step 2 of auth: make sure the user still exists and is not blocked.
 * We also refresh req.user.role from the database, in case an admin changed it
 * after the token was created.
 */
export const verifyActiveUser = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }

  const user = await getDB()
    .collection<UserDocument>('users')
    .findOne({ _id: toObjectId(req.user.userId, 'user') });

  if (!user) {
    throw new AppError('User account no longer exists', 401);
  }

  if (user.status === 'blocked') {
    throw new AppError('Your account has been blocked. Contact an administrator.', 403);
  }

  req.user.role = user.role;
  next();
});
