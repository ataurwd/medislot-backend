import { Router } from 'express';
import { verifyActiveUser, verifyToken } from '../../middlewares/auth.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import * as usersController from './users.controller';
import { updateProfileSchema } from './users.validation';

const router = Router();

router.use(verifyToken, verifyActiveUser);

router.get('/me', usersController.getMe);
router.patch('/me', validateRequest(updateProfileSchema), usersController.updateMe);

export const usersRoutes = router;
