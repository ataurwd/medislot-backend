import { Router } from 'express';
import { verifyActiveUser, verifyToken } from '../../middlewares/auth.middleware';
import { verifyRole } from '../../middlewares/role.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import * as adminController from './admin.controller';
import { updateUserRoleSchema, updateUserStatusSchema } from './admin.validation';

const router = Router();

router.use(verifyToken, verifyActiveUser, verifyRole('admin'));

router.get('/stats', adminController.getStats);
router.get('/users', adminController.getUsers);
router.patch('/users/:id/role', validateRequest(updateUserRoleSchema), adminController.updateUserRole);
router.patch('/users/:id/status', validateRequest(updateUserStatusSchema), adminController.updateUserStatus);
router.get('/appointments', adminController.getAppointments);

export const adminRoutes = router;
