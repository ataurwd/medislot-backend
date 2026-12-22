import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import * as usersService from './users.service';

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await usersService.getUserProfile(req.user!.userId);
  res.status(200).json({
    success: true,
    data: user,
  });
});

export const updateMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await usersService.updateUserProfile(req.user!.userId, req.body);
  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: user,
  });
});
