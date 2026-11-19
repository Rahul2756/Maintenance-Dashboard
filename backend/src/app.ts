import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import { config } from './config/env';
import { healthRouter } from './routes/health.routes';
import { authRouter } from './routes/auth.routes';
import { workEntryRouter } from './routes/workEntry.routes';
import { WorkEntryController } from './controllers/workEntry.controller';
import { PhotoController } from './controllers/photo.controller';
import { authenticateJwt } from './middleware/auth.middleware';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

export function createApp(): Application {
  const app = express();

  // CORS Configuration
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (e.g. mobile apps, curl, Postman)
        if (!origin) return callback(null, true);
        if (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    })
  );

  // Body Parsing Middleware
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Root Info Route
  app.get('/', (req: Request, res: Response) => {
    res.status(200).json({
      service: 'NH-334 Highway Maintenance Dashboard Backend',
      status: 'active',
      phase: 'Phase 6 - Photo Upload & Verification',
      endpoints: {
        health: '/api/health',
        dbStatus: '/api/db-status',
        auth: {
          login: 'POST /api/auth/login',
          me: 'GET /api/auth/me',
          logout: 'POST /api/auth/logout',
        },
        workEntries: {
          create: 'POST /api/work-entries',
          list: 'GET /api/work-entries',
          getById: 'GET /api/work-entries/:id',
          update: 'PUT /api/work-entries/:id',
        },
        photos: {
          upload: 'POST /api/work-entries/:entryId/photos',
          unavailable: 'POST /api/work-entries/:entryId/photos/unavailable',
          list: 'GET /api/work-entries/:entryId/photos',
          file: 'GET /api/work-entries/:entryId/photos/file/*',
        },
        metadata: {
          activities: 'GET /api/activities',
          project: 'GET /api/project',
        },
      },
    });
  });

  // Mount API Routers
  app.use('/api', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/work-entries', workEntryRouter);
  app.get('/api/photos/:photoId/file', authenticateJwt, PhotoController.getPhotoFileById);
  app.get('/api/photos/:photoId', authenticateJwt, PhotoController.getPhotoFileById);
  app.get('/api/photos/file/*', authenticateJwt, PhotoController.getPhotoFile);
  app.get('/api/activities', authenticateJwt, WorkEntryController.listActivities);
  app.get('/api/project', authenticateJwt, WorkEntryController.getProjectInfo);

  // 404 Handler for undefined routes
  app.use(notFoundHandler);

  // Global Centralized Error Handler
  app.use(errorHandler);

  return app;
}
