import { Router, Request, Response } from 'express';
import { getDatabaseStatus } from '../config/db';
import { config } from '../config/env';

export const healthRouter = Router();

/**
 * GET /api/health
 * Returns service health, uptime, and system status
 */
healthRouter.get('/health', (req: Request, res: Response) => {
  const uptimeSeconds = process.uptime();
  const memoryUsage = process.memoryUsage();

  res.status(200).json({
    status: 'healthy',
    service: 'NH-334 Maintenance Dashboard API',
    version: '1.0.0',
    environment: config.nodeEnv,
    timestamp: new Date().toISOString(),
    uptime: `${Math.floor(uptimeSeconds / 60)}m ${Math.floor(uptimeSeconds % 60)}s`,
    uptimeSeconds: Math.round(uptimeSeconds),
    memory: {
      heapUsedMb: Math.round((memoryUsage.heapUsed / 1024 / 1024) * 100) / 100,
      rssMb: Math.round((memoryUsage.rss / 1024 / 1024) * 100) / 100,
    },
  });
});

/**
 * GET /api/db-status
 * Returns live MongoDB connection status
 */
healthRouter.get('/db-status', (req: Request, res: Response) => {
  const dbStatus = getDatabaseStatus();

  const statusCode = dbStatus.connected ? 200 : 503;

  res.status(statusCode).json({
    database: 'mongodb',
    connected: dbStatus.connected,
    state: dbStatus.state,
    host: dbStatus.host,
    name: dbStatus.name,
    error: dbStatus.error,
    timestamp: new Date().toISOString(),
    hint: dbStatus.connected
      ? 'MongoDB Atlas connection active'
      : 'Check MONGODB_URI in backend/.env if using Atlas or verify local mongod is running.',
  });
});
