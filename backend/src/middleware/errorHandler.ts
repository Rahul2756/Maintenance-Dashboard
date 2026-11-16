import { Request, Response, NextFunction } from 'express';
import { config } from '../config/env';

/**
 * 404 Handler for undefined API routes
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: 'Route Not Found',
    path: req.originalUrl,
    method: req.method,
  });
}

/**
 * Global centralized error handling middleware
 */
export function errorHandler(
  err: Error & { status?: number; statusCode?: number; code?: string },
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void {
  if (err.name === 'MulterError') {
    res.status(400).json({
      success: false,
      error: err.code === 'LIMIT_FILE_SIZE' ? 'File size exceeds the 15 MB limit.' : err.message,
    });
    return;
  }

  const statusCode = err.status || err.statusCode || 500;
  const isDev = config.nodeEnv === 'development';

  console.error(`[Error] ${req.method} ${req.originalUrl}:`, err);

  res.status(statusCode).json({
    success: false,
    error: err.message || 'Internal Server Error',
    ...(isDev && { stack: err.stack }),
  });
}
