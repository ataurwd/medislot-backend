import { Router } from 'express';
import { verifyActiveUser, verifyToken } from '../../middlewares/auth.middleware';
import { verifyRole } from '../../middlewares/role.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import * as specialtiesController from './specialties.controller';
import { createSpecialtySchema, updateSpecialtySchema } from './specialties.validation';

const router = Router();

router.get('/', specialtiesController.getSpecialties);

router.post(
  '/',
  verifyToken,
  verifyActiveUser,
  verifyRole('admin'),
  validateRequest(createSpecialtySchema),
  specialtiesController.createSpecialty
);

router.patch(
  '/:id',
  verifyToken,
  verifyActiveUser,
  verifyRole('admin'),
  validateRequest(updateSpecialtySchema),
  specialtiesController.updateSpecialty
);

router.delete(
  '/:id',
  verifyToken,
  verifyActiveUser,
  verifyRole('admin'),
  specialtiesController.deleteSpecialty
);

export const specialtiesRoutes = router;
