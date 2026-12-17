import env from '../config/env.js';

/**
 * Centralized Express error-handling middleware.
 * Avoids exposing stack traces in production and normalizes Mongoose errors.
 */
export function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errors = Array.isArray(err.errors) ? err.errors : [];

  if (err.name === 'ValidationError') {
    statusCode = 400;
    const mongooseErrors = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    message = mongooseErrors[0]?.message || 'Validation failed.';
    errors = mongooseErrors;
  } else if (err.code === 11000) {
    statusCode = 409;
    message = 'A record with these details already exists.';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid identifier format.';
  }

  if (statusCode >= 500 && env.nodeEnv === 'production') {
    message = 'Internal Server Error';
  }

  const payload = {
    success: false,
    message,
  };

  if (errors.length > 0) {
    payload.errors = errors;
  }

  if (env.nodeEnv === 'development' && err.stack) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}
