import { ApiError } from '../utils/ApiError.js';

/**
 * Handles unmatched routes and forwards a 404 ApiError to the error middleware.
 */
export function notFoundHandler(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}
