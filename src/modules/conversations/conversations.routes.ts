import { Router } from 'express';
import { verifyActiveUser, verifyToken } from '../../middlewares/auth.middleware';
import { verifyRole } from '../../middlewares/role.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import * as conversationsController from './conversations.controller';
import { sendMessageSchema } from './conversations.validation';

const router = Router();

router.use(verifyToken, verifyActiveUser, verifyRole('patient', 'doctor'));

router.get('/', conversationsController.getMyConversations);
router.post('/appointment/:appointmentId', conversationsController.getOrCreateByAppointment);
router.get('/:id', conversationsController.getConversation);
router.get('/:id/messages', conversationsController.getMessages);
router.post('/:id/messages', validateRequest(sendMessageSchema), conversationsController.sendMessage);

export const conversationsRoutes = router;
