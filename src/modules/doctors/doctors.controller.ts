import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import * as doctorsService from './doctors.service';

export const getDoctors = asyncHandler(async (req: Request, res: Response) => {
  const result = await doctorsService.listDoctors({
    search: req.query.search as string | undefined,
    specialty: req.query.specialty as string | undefined,
    sort: req.query.sort as string | undefined,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 9,
    includeAll: req.query.includeAll === 'true',
  });

  res.status(200).json({
    success: true,
    data: result.data,
    meta: result.meta,
  });
});

export const getDoctorById = asyncHandler(async (req: Request, res: Response) => {
  const data = await doctorsService.getDoctorById(String(req.params.id));
  res.status(200).json({ success: true, data });
});

export const createDoctor = asyncHandler(async (req: Request, res: Response) => {
  const data = await doctorsService.createDoctor(req.body);
  res.status(201).json({ success: true, message: 'Doctor created', data });
});

export const updateDoctor = asyncHandler(async (req: Request, res: Response) => {
  const data = await doctorsService.updateDoctor(String(req.params.id), req.user!, req.body);
  res.status(200).json({ success: true, message: 'Doctor profile updated', data });
});

export const deleteDoctor = asyncHandler(async (req: Request, res: Response) => {
  await doctorsService.deactivateDoctor(String(req.params.id));
  res.status(200).json({ success: true, message: 'Doctor deactivated' });
});

export const getMyPatients = asyncHandler(async (req: Request, res: Response) => {
  const data = await doctorsService.getDoctorPatients(req.user!.userId);
  res.status(200).json({ success: true, data });
});
