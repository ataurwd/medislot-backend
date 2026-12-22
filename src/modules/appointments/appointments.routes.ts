import { Router } from 'express';
import { verifyActiveUser, verifyToken } from '../../middlewares/auth.middleware';
import { verifyRole } from '../../middlewares/role.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import * as appointmentsController from './appointments.controller';
import {
  cancelAppointmentSchema,
  createAppointmentSchema,
  updateAppointmentStatusSchema,
} from './appointments.validation';

const router = Router();

router.use(verifyToken, verifyActiveUser);

router.get('/', appointmentsController.getAppointments);
router.get('/stats', appointmentsController.getStats);

router.post(
  '/',
  verifyRole('patient'),
  validateRequest(createAppointmentSchema),
  appointmentsController.createAppointment
);

router.patch(
  '/:id/status',
  verifyRole('doctor'),
  validateRequest(updateAppointmentStatusSchema),
  appointmentsController.updateStatus
);

router.patch(
  '/:id/cancel',
  verifyRole('patient'),
  validateRequest(cancelAppointmentSchema),
  appointmentsController.cancelAppointment
);

export const appointmentsRoutes = router;
