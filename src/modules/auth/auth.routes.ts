import { Router } from 'express';
import { verifyActiveUser, verifyToken } from '../../middlewares/auth.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import * as authController from './auth.controller';
import { googleAuthSchema, loginSchema, registerSchema } from './auth.validation';

const router = Router();

router.post('/register', validateRequest(registerSchema), authController.register);
router.post('/login', validateRequest(loginSchema), authController.login);
router.post('/google', validateRequest(googleAuthSchema), authController.googleLogin);
router.post('/logout', authController.logout);
router.get('/me', verifyToken, verifyActiveUser, authController.getMe);

export const authRoutes = router;
