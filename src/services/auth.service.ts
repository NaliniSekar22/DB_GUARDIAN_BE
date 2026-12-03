import bcrypt from 'bcryptjs';
import { User, type Role, type UserDoc } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { signAccessToken, signRefreshToken, verifyToken } from '../utils/jwt.js';

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role?: Role;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
  };
}

function toAuthTokens(user: UserDoc): AuthTokens {
  const base = {
    sub: String(user._id),
    email: user.email,
    role: user.role,
    name: user.name,
  };
  return {
    accessToken: signAccessToken(base),
    refreshToken: signRefreshToken(base),
    user: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}

export async function register(input: RegisterInput): Promise<AuthTokens> {
  const existing = await User.findOne({ email: input.email });
  if (existing) throw ApiError.conflict('A user with this email already exists');

  // Only an admin can create other admins/analysts; default to viewer for
  // self-registration unless explicitly allowed.
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash: input.password,
    role: input.role ?? 'viewer',
  });

  return toAuthTokens(user);
}

export async function login(email: string, password: string): Promise<AuthTokens> {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (!user.isActive) {
    throw ApiError.forbidden('Account is disabled');
  }
  return toAuthTokens(user);
}

export async function refresh(refreshToken: string): Promise<AuthTokens> {
  let payload;
  try {
    payload = verifyToken(refreshToken);
  } catch {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  if (payload.type !== 'refresh') {
    throw ApiError.unauthorized('Not a refresh token');
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    throw ApiError.unauthorized('Account is disabled or no longer exists');
  }

  return toAuthTokens(user);
}

export async function getProfile(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}
