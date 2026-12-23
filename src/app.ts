import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler } from './middlewares/error.middleware';
import { adminRoutes } from './modules/admin/admin.routes';
import { appointmentsRoutes } from './modules/appointments/appointments.routes';
import { authRoutes } from './modules/auth/auth.routes';
import { doctorsRoutes } from './modules/doctors/doctors.routes';
import { notificationsRoutes } from './modules/notifications/notifications.routes';
import { slotsRoutes } from './modules/slots/slots.routes';
import { specialtiesRoutes } from './modules/specialties/specialties.routes';
import { usersRoutes } from './modules/users/users.routes';
import { AppError } from './utils/AppError';

export function createApp(): Application {
  const app = express();

  app.set('trust proxy', 1);

  const allowedOrigins = env.CLIENT_URL.split(',').map((origin) => origin.trim());

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
      credentials: true,
    })
  );
  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.get('/', (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: 'MediSlot Backend API is running',
      health: '/api/v1/health',
    });
  });

  app.get('/api/v1/health', (_req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      message: 'MediSlot API is healthy',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', usersRoutes);
  app.use('/api/v1/specialties', specialtiesRoutes);
  app.use('/api/v1/doctors', doctorsRoutes);
  app.use('/api/v1/slots', slotsRoutes);
  app.use('/api/v1/appointments', appointmentsRoutes);
  app.use('/api/v1/notifications', notificationsRoutes);
  app.use('/api/v1/admin', adminRoutes);

  app.use((_req, _res, next) => {
    next(new AppError('Route not found', 404));
  });

  app.use(errorHandler);

  return app;
}
