import { type NextFunction, type Request, type Response } from 'express';
import { User, type Role } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyToken } from '../utils/jwt.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: Role;
  name: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw ApiError.unauthorized('Missing bearer token');
    }

    const token = header.slice('Bearer '.length).trim();
    const payload = verifyToken(token);

    if (payload.type !== 'access') {
      throw ApiError.unauthorized('Invalid token type');
    }

    const user = await User.findById(payload.sub).select('+passwordHash').lean();
    if (!user || !user.isActive) {
      throw ApiError.unauthorized('Account is disabled or no longer exists');
    }

    req.user = {
      id: String(user._id),
      email: user.email,
      role: user.role,
      name: user.name,
    };
    next();
  } catch (err) {
    next(
      err instanceof ApiError
        ? err
        : ApiError.unauthorized('Invalid or expired token'),
    );
  }
}

export function authorize(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(ApiError.unauthorized('Not authenticated'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(ApiError.forbidden('Insufficient permissions for this action'));
      return;
    }
    next();
  };
}
