import { Router } from 'express';
import { verifyActiveUser, verifyToken } from '../../middlewares/auth.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import * as notificationsController from './notifications.controller';
import { markNotificationReadSchema } from './notifications.validation';

const router = Router();

router.use(verifyToken, verifyActiveUser);

router.get('/', notificationsController.getMyNotifications);
router.patch('/read-all', notificationsController.markAllAsRead);
router.patch('/:id/read', validateRequest(markNotificationReadSchema), notificationsController.markAsRead);

export const notificationsRoutes = router;
