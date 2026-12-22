import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import * as specialtiesService from './specialties.service';

export const getSpecialties = asyncHandler(async (req: Request, res: Response) => {
  const includeInactive = req.query.includeInactive === 'true';
  const data = await specialtiesService.listSpecialties(includeInactive);
  res.status(200).json({ success: true, data });
});

export const createSpecialty = asyncHandler(async (req: Request, res: Response) => {
  const data = await specialtiesService.createSpecialty(req.body);
  res.status(201).json({ success: true, message: 'Specialty created', data });
});

export const updateSpecialty = asyncHandler(async (req: Request, res: Response) => {
  const data = await specialtiesService.updateSpecialty(String(req.params.id), req.body);
  res.status(200).json({ success: true, message: 'Specialty updated', data });
});

export const deleteSpecialty = asyncHandler(async (req: Request, res: Response) => {
  const result = await specialtiesService.deleteSpecialty(String(req.params.id));
  res.status(200).json({
    success: true,
    message: result.softDeleted ? 'Specialty deactivated' : 'Specialty deleted',
  });
});
