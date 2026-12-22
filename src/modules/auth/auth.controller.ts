import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { clearAuthCookie, setAuthCookie } from '../../utils/jwt';
import * as authService from './auth.service';

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { user, token } = await authService.registerUser(req.body);
  setAuthCookie(res, token);

  res.status(201).json({
    success: true,
    message: 'Account created successfully',
    data: user,
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { user, token } = await authService.loginUser(req.body);
  setAuthCookie(res, token);

  res.status(200).json({
    success: true,
    message: 'Logged in successfully',
    data: user,
  });
});

export const googleLogin = asyncHandler(async (req: Request, res: Response) => {
  const { user, token } = await authService.loginWithGoogle(req.body.idToken);
  setAuthCookie(res, token);

  res.status(200).json({
    success: true,
    message: 'Logged in with Google successfully',
    data: user,
  });
});

export const logout = asyncHandler(async (_req: Request, res: Response) => {
  clearAuthCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getCurrentUser(req.user!.userId);

  res.status(200).json({
    success: true,
    data: user,
  });
});
