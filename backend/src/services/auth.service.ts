import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User, IUser } from '../models/User';
import { config } from '../config/env';

export interface TokenPayload {
  userId: string;
  email: string;
  role: 'admin' | 'team_lead';
}

export interface AuthenticatedUserView {
  id: string;
  fullName: string;
  email: string;
  role: 'admin' | 'team_lead';
  status: 'active' | 'inactive';
  lastLoginAt?: Date | null;
}

export interface LoginResult {
  user: AuthenticatedUserView;
  token: string;
  expiresIn: string;
}

export class AuthService {
  /**
   * Hashes a plaintext password using bcrypt
   */
  public static async hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
  }

  /**
   * Compares a plaintext password against a stored bcrypt hash
   */
  public static async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  /**
   * Generates a signed JWT with standard claims
   */
  public static generateToken(payload: TokenPayload): string {
    return jwt.sign(
      {
        userId: payload.userId,
        email: payload.email,
        role: payload.role,
      },
      config.jwtSecret,
      {
        expiresIn: config.jwtExpiresIn as any,
      }
    );
  }

  /**
   * Verifies and decodes a signed JWT
   */
  public static verifyToken(token: string): TokenPayload {
    const decoded = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    if (!decoded || !decoded.userId || !decoded.email || !decoded.role) {
      throw new Error('Invalid token payload structure.');
    }
    return {
      userId: String(decoded.userId),
      email: String(decoded.email),
      role: decoded.role as 'admin' | 'team_lead',
    };
  }

  /**
   * Authenticates user credentials and returns safe user profile + JWT
   * Uses generic error messages to prevent account enumeration.
   */
  public static async authenticateUser(
    rawEmail: string,
    plaintextPassword: string
  ): Promise<LoginResult> {
    const normalizedEmail = rawEmail.trim().toLowerCase();

    // 1. Query user by email
    const user = await User.findOne({ email: normalizedEmail }).exec();

    // Generic error message to prevent account enumeration attacks
    const GENERIC_AUTH_ERROR = 'Invalid email or password.';

    if (!user) {
      throw new Error(GENERIC_AUTH_ERROR);
    }

    // 2. Verify password hash using bcrypt FIRST (prevents account enumeration)
    const isPasswordValid = await this.comparePassword(plaintextPassword, user.passwordHash);
    if (!isPasswordValid) {
      throw new Error(GENERIC_AUTH_ERROR);
    }

    // 3. Reject inactive user accounts ONLY after successful password verification
    if (user.status !== 'active') {
      throw new Error('Account is inactive. Please contact your system administrator.');
    }

    // 4. Update lastLoginAt timestamp asynchronously
    try {
      user.lastLoginAt = new Date();
      await user.save();
    } catch (saveErr) {
      // Non-blocking log if timestamp update fails
      console.warn('[Auth] Failed to update lastLoginAt:', saveErr);
    }

    // 5. Generate signed JWT token
    const token = this.generateToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
    });

    // 6. Return sanitized user view (never exposes passwordHash)
    return {
      user: {
        id: user._id.toString(),
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        status: user.status,
        lastLoginAt: user.lastLoginAt,
      },
      token,
      expiresIn: config.jwtExpiresIn,
    };
  }
}
