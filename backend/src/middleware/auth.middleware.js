import { authConfig } from '../config/auth.js';
import User from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import { sanitizeUser, verifyAuthToken } from '../utils/jwt.js';

/**
 * Authenticates requests using the HttpOnly JWT cookie.
 */
export async function authenticate(req, _res, next) {
  try {
    const token = req.cookies?.[authConfig.cookieName];

    if (!token || typeof token !== 'string') {
      return next(new ApiError(401, 'Authentication required.'));
    }

    let decoded;
    try {
      decoded = verifyAuthToken(token);
    } catch {
      return next(new ApiError(401, 'Invalid or expired authentication session.'));
    }

    if (!decoded?.sub) {
      return next(new ApiError(401, 'Invalid or expired authentication session.'));
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new ApiError(401, 'Invalid or expired authentication session.'));
    }

    if (!user.isActive) {
      return next(new ApiError(403, 'Account is inactive. Please contact support.'));
    }

    req.user = sanitizeUser(user);
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Role-based authorization middleware for protected routes (e.g. future admin routes).
 */
export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have permission to perform this action.'));
    }

    return next();
  };
}
