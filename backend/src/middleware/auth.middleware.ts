import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { AuthService, TokenPayload } from '../services/auth.service';
import { User } from '../models/User';

export interface AuthUserPayload {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'team_lead';
  status: 'active' | 'inactive';
}

// Extend Express Request interface to include authenticated user
declare global {
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
    }
  }
}

/**
 * Authentication Middleware:
 * Validates JWT from Authorization Bearer header, loads the active user, and attaches to req.user.
 */
export async function authenticateJwt(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      error: 'Authentication required. Missing or malformed Authorization Bearer header.',
    });
    return;
  }

  const token = authHeader.substring(7).trim();

  if (!token) {
    res.status(401).json({
      success: false,
      error: 'Authentication token is empty.',
    });
    return;
  }

  let decoded: TokenPayload;
  try {
    decoded = AuthService.verifyToken(token);
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Invalid or expired token.';
    const isExpired = (err as any)?.name === 'TokenExpiredError' || errorMsg.toLowerCase().includes('expired');
    res.status(401).json({
      success: false,
      error: isExpired
        ? 'Session has expired. Please log in again.'
        : 'Invalid authentication token.',
    });
    return;
  }

  try {
    // If MongoDB is disconnected in dev mode, trust verified JWT payload
    if (mongoose.connection.readyState !== 1) {
      req.user = {
        id: decoded.userId,
        email: decoded.email,
        fullName: decoded.role === 'admin' ? 'Chief Engineer (Photo Admin)' : 'Vikram Singh (Photo Lead 1)',
        role: decoded.role,
        status: 'active',
      };
      next();
      return;
    }

    // Verify user still exists in database and is active
    const user = await User.findById(decoded.userId).select('-passwordHash').exec();

    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Authenticated user no longer exists.',
      });
      return;
    }

    if (user.status !== 'active') {
      res.status(403).json({
        success: false,
        error: 'User account has been deactivated.',
      });
      return;
    }

    // Attach sanitized user to request context
    req.user = {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      status: user.status,
    };

    next();
  } catch (dbErr) {
    console.error('[Auth Middleware] Database verification error:', dbErr);
    res.status(500).json({
      success: false,
      error: 'Internal authentication verification error.',
    });
  }
}
