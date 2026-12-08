import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../lib/env';
import { AppError } from './errorHandler';

export type StaffRole = 'kitchen' | 'admin';

export interface AuthTokenPayload {
  role: StaffRole;
  sub: string;
}

declare global {
  namespace Express {
    interface Request {
      staff?: AuthTokenPayload;
    }
  }
}

export function timingSafeEquals(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function signStaffToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: payload.role === 'kitchen' ? '24h' : '12h',
  });
}

export function verifyStaffToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET) as jwt.JwtPayload;
  if (
    !decoded ||
    (decoded.role !== 'kitchen' && decoded.role !== 'admin') ||
    typeof decoded.sub !== 'string'
  ) {
    throw new AppError(401, 'Invalid authentication token');
  }
  return {
    role: decoded.role,
    sub: decoded.sub,
  };
}

export function requireAuth(...allowedRoles: StaffRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new AppError(401, 'Authentication required'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const payload = verifyStaffToken(token);
      if (allowedRoles.length > 0 && !allowedRoles.includes(payload.role)) {
        next(new AppError(403, 'Insufficient permissions'));
        return;
      }
      req.staff = payload;
      next();
    } catch (err) {
      next(err instanceof AppError ? err : new AppError(401, 'Invalid or expired token'));
    }
  };
}
