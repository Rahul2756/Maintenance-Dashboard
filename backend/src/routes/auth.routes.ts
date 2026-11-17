import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { AuthController } from '../controllers/auth.controller';
import { authenticateJwt } from '../middleware/auth.middleware';

export const authRouter = Router();

// Dedicated Brute-force Protection Rate Limiter for Login Attempts
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 10 : 100, // Max 10 in prod, 100 in dev
  standardHeaders: true,



  
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many login attempts from this IP. Please try again after 15 minutes.',
  },
});

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate registered Admin or Team Lead credentials
 * @access  Public (Rate limited)
 */
authRouter.post('/login', loginRateLimiter, AuthController.login);

/**
 * @route   GET /api/auth/me
 * @desc    Get currently authenticated user's profile
 * @access  Private (Requires valid JWT)
 */
authRouter.get('/me', authenticateJwt, AuthController.getMe);

/**
 * @route   POST /api/auth/logout
 * @desc    Stateless client-side logout instruction
 * @access  Private (Requires valid JWT)
 */
authRouter.post('/logout', authenticateJwt, AuthController.logout);
