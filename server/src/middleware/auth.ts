import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { HttpError } from '../errors';

export type Role = 'admin' | 'staff';
export interface AuthUser { id: number; name: string; email: string; role: Role }

declare global {
  namespace Express {
    interface Request { user?: AuthUser }
  }
}

/** Requires a valid "Authorization: Bearer <token>" header. */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, 'UNAUTHORIZED', 'Login required'));
  try {
    req.user = jwt.verify(token, config.jwtSecret) as AuthUser;
    next();
  } catch {
    next(new HttpError(401, 'UNAUTHORIZED', 'Session expired, please log in again'));
  }
}

/** Allows only the given roles. Use after requireAuth. */
export const requireRole = (...roles: Role[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new HttpError(403, 'FORBIDDEN', 'You do not have permission for this action'));
  }
  next();
};
