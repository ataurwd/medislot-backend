import { Router } from 'express';
import { verifyActiveUser, verifyToken } from '../../middlewares/auth.middleware';
import { verifyRole } from '../../middlewares/role.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import * as slotsController from '../slots/slots.controller';
import * as doctorsController from './doctors.controller';
import { createDoctorSchema, updateDoctorSchema } from './doctors.validation';

const router = Router();

router.get('/', doctorsController.getDoctors);
router.get(
  '/me/patients',
  verifyToken,
  verifyActiveUser,
  verifyRole('doctor'),
  doctorsController.getMyPatients
);
router.get('/:id', doctorsController.getDoctorById);
router.get('/:id/slots', slotsController.getDoctorSlots);

router.post(
  '/',
  verifyToken,
  verifyActiveUser,
  verifyRole('admin'),
  validateRequest(createDoctorSchema),
  doctorsController.createDoctor
);

router.patch(
  '/:id',
  verifyToken,
  verifyActiveUser,
  verifyRole('admin', 'doctor'),
  validateRequest(updateDoctorSchema),
  doctorsController.updateDoctor
);

router.delete(
  '/:id',
  verifyToken,
  verifyActiveUser,
  verifyRole('admin'),
  doctorsController.deleteDoctor
);

export const doctorsRoutes = router;
