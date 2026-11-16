import { Request, Response } from 'express';
import { validateLoginInput } from '../validators/auth.validator';
import { AuthService } from '../services/auth.service';

export class AuthController {
  /**
   * POST /api/auth/login
   * Authenticates registered Admin or Team Lead credentials and issues a signed JWT
   */
  public static async login(req: Request, res: Response): Promise<void> {
    const validation = validateLoginInput(req.body);

    if (!validation.isValid || !validation.sanitizedEmail || !validation.sanitizedPassword) {
      res.status(400).json({
        success: false,
        error: validation.error || 'Invalid login request body.',
      });
      return;
    }

    try {
      const result = await AuthService.authenticateUser(
        validation.sanitizedEmail,
        validation.sanitizedPassword
      );

      res.status(200).json({
        success: true,
        message: 'Login successful.',
        data: {
          user: result.user,
          token: result.token,
          expiresIn: result.expiresIn,
        },
      });
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Authentication failed.';

      // Specific 403 status if account is inactive
      if (errorMessage.includes('inactive')) {
        res.status(403).json({
          success: false,
          error: errorMessage,
        });
        return;
      }

      // Generic 401 status for credential mismatches (anti-enumeration)
      res.status(401).json({
        success: false,
        error: errorMessage,
      });
    }
  }

  /**
   * GET /api/auth/me
   * Returns current authenticated user's profile
   */
  public static async getMe(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required. No user session found.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        user: req.user,
      },
    });
  }

  /**
   * POST /api/auth/logout
   * Stateless JWT logout endpoint.
   * Client-side instruction to discard stored token.
   */
  public static async logout(req: Request, res: Response): Promise<void> {
    res.status(200).json({
      success: true,
      message: 'Logged out successfully. Please discard the token on the client.',
      note: 'JWT authentication is stateless. The client application must remove the token from local storage or memory. The server does not maintain an active session store in this phase.',
    });
  }
}
