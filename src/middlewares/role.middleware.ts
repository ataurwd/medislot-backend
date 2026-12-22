import { NextFunction, Request, Response } from 'express';
import { UserRole } from '../types/user.types';
import { AppError } from '../utils/AppError';

/**
 * Restricts route access to users whose role is in allowedRoles.
 */
export function verifyRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('You do not have permission to perform this action', 403));
      return;
    }

    next();
  };
}
