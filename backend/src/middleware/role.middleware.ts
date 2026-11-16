import { Request, Response, NextFunction } from 'express';

export type UserRole = 'admin' | 'team_lead';

/**
 * Reusable Role-Based Access Control (RBAC) Middleware.
 * Enforces that req.user possesses one of the allowed roles.
 */
export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required. No user context attached.',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: `Forbidden: Access requires one of [${allowedRoles.join(', ')}] permissions. Current role: ${req.user.role}`,
      });
      return;
    }

    next();
  };
}

/**
 * Pre-configured role guards
 */
export const requireAdmin = authorizeRoles('admin');
export const requireTeamLeadOrAdmin = authorizeRoles('admin', 'team_lead');
