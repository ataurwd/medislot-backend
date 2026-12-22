import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import * as slotsService from './slots.service';

export const getDoctorSlots = asyncHandler(async (req: Request, res: Response) => {
  const date = req.query.date as string | undefined;
  const status = req.query.status as 'Available' | 'Booked' | 'all' | undefined;
  const data = await slotsService.getDoctorSlots(String(req.params.id), { date, status });
  res.status(200).json({ success: true, data });
});

export const getMySlots = asyncHandler(async (req: Request, res: Response) => {
  const date = req.query.date as string | undefined;
  const data = await slotsService.getDoctorSlots(req.user!.userId, { date, status: 'all' });
  res.status(200).json({ success: true, data });
});

export const createSlot = asyncHandler(async (req: Request, res: Response) => {
  const data = await slotsService.createSlot(req.user!.userId, req.body);
  res.status(201).json({ success: true, message: 'Time slot created', data });
});

export const createBatchSlots = asyncHandler(async (req: Request, res: Response) => {
  const data = await slotsService.createBatchSlots(req.user!.userId, req.body);
  res.status(201).json({
    success: true,
    message: `${data.length} time slot(s) created`,
    data,
  });
});

export const updateSlot = asyncHandler(async (req: Request, res: Response) => {
  const data = await slotsService.updateSlot(String(req.params.id), req.user!.userId, req.body);
  res.status(200).json({ success: true, message: 'Time slot updated', data });
});

export const deleteSlot = asyncHandler(async (req: Request, res: Response) => {
  await slotsService.deleteSlot(String(req.params.id), req.user!.userId);
  res.status(200).json({ success: true, message: 'Time slot deleted' });
});
