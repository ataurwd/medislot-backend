import { Request, Response } from 'express';
import { AppointmentStatus } from '../../types/domain.types';
import { UserRole, UserStatus } from '../../types/user.types';
import { asyncHandler } from '../../utils/asyncHandler';
import * as adminService from './admin.service';

export const getStats = asyncHandler(async (_req: Request, res: Response) => {
  const data = await adminService.getPlatformStats();
  res.status(200).json({ success: true, data });
});

export const getUsers = asyncHandler(async (req: Request, res: Response) => {
  const result = await adminService.listUsers({
    search: req.query.search as string | undefined,
    role: req.query.role as UserRole | undefined,
    status: req.query.status as UserStatus | undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });
  res.status(200).json({
    success: true,
    data: result.data,
    meta: result.meta,
  });
});

export const updateUserRole = asyncHandler(async (req: Request, res: Response) => {
  const data = await adminService.updateUserRole(
    String(req.params.id),
    req.user!.userId,
    req.body.role
  );
  res.status(200).json({ success: true, message: 'User role updated', data });
});

export const updateUserStatus = asyncHandler(async (req: Request, res: Response) => {
  const data = await adminService.updateUserStatus(
    String(req.params.id),
    req.user!.userId,
    req.body.status
  );
  res.status(200).json({ success: true, message: 'User status updated', data });
});

export const getAppointments = asyncHandler(async (req: Request, res: Response) => {
  const result = await adminService.listAllAppointments({
    status: req.query.status as AppointmentStatus | undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });
  res.status(200).json({
    success: true,
    data: result.data,
    meta: result.meta,
  });
});
