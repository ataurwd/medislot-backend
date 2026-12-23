import { Request, Response } from 'express';
import { AppointmentStatus } from '../../types/domain.types';
import { asyncHandler } from '../../utils/asyncHandler';
import * as appointmentsService from './appointments.service';

// Controllers only read the request, call the service, and send the response.
// All business rules live in appointments.service.ts.

export const createAppointment = asyncHandler(async (req: Request, res: Response) => {
  const data = await appointmentsService.bookAppointment(req.user!.userId, req.body);
  res.status(201).json({ success: true, message: 'Appointment booked successfully', data });
});

export const getAppointments = asyncHandler(async (req: Request, res: Response) => {
  const result = await appointmentsService.listAppointments(req.user!, {
    status: req.query.status as AppointmentStatus | undefined,
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json({ success: true, data: result.data, meta: result.meta });
});

export const getStats = asyncHandler(async (req: Request, res: Response) => {
  const data = await appointmentsService.getAppointmentStats(req.user!);
  res.status(200).json({ success: true, data });
});

export const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const data = await appointmentsService.updateAppointmentStatus(
    String(req.params.id),
    req.user!.userId,
    req.body.status
  );
  res.status(200).json({
    success: true,
    message: `Appointment ${req.body.status.toLowerCase()}`,
    data,
  });
});

export const cancelAppointment = asyncHandler(async (req: Request, res: Response) => {
  const data = await appointmentsService.cancelAppointment(String(req.params.id), req.user!.userId);
  res.status(200).json({ success: true, message: 'Appointment cancelled', data });
});
