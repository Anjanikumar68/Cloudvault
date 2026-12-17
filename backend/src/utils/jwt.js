import jwt from 'jsonwebtoken';
import { authConfig } from '../config/auth.js';

const JWT_ISSUER = 'cloudvault-api';

/**
 * Signs a JWT containing minimal non-sensitive claims.
 */
export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    authConfig.jwtSecret,
    {
      expiresIn: authConfig.jwtExpiresIn,
      issuer: JWT_ISSUER,
    }
  );
}

/**
 * Verifies a JWT token against configured secret and issuer.
 */
export function verifyAuthToken(token) {
  return jwt.verify(token, authConfig.jwtSecret, {
    issuer: JWT_ISSUER,
  });
}

/**
 * Returns a sanitized user object safe for API responses and req.user.
 */
export function sanitizeUser(user) {
  return {
    id: (user._id ?? user.id).toString(),
    name: user.name,
    email: user.email,
    avatar: user.avatar || '',
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
