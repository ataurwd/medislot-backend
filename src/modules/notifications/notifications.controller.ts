import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import * as notificationsService from './notifications.service';

export const getMyNotifications = asyncHandler(async (req: Request, res: Response) => {
  const result = await notificationsService.listMyNotifications(req.user!.userId, {
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const markAsRead = asyncHandler(async (req: Request, res: Response) => {
  const data = await notificationsService.markAsRead(String(req.params.id), req.user!.userId);
  res.status(200).json({ success: true, data });
});

export const markAllAsRead = asyncHandler(async (req: Request, res: Response) => {
  const updated = await notificationsService.markAllAsRead(req.user!.userId);
  res.status(200).json({ success: true, message: `${updated} notification(s) marked as read` });
});
