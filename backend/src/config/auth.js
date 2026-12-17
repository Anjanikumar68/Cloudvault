import env from './env.js';

/**
 * Validates required authentication environment configuration.
 * Fails fast if JWT_SECRET is missing.
 */
export function validateAuthConfig() {
  if (!env.jwtSecret) {
    throw new Error(
      'Missing JWT_SECRET in environment variables. Set JWT_SECRET in backend/.env before starting the server.'
    );
  }
}

const isProduction = env.nodeEnv === 'production';

/**
 * Centralized JWT and cookie configuration.
 *
 * Production cross-site note:
 * If frontend and backend are later hosted on different domains (cross-site),
 * update `sameSite` to `'none'`, keep `secure: true` over HTTPS, and add
 * CSRF protection (e.g., double-submit CSRF token or custom request header check).
 */
export const authConfig = {
  cookieName: 'cloudvault_token',
  jwtExpiresIn: '1d',
  cookieMaxAgeMs: 24 * 60 * 60 * 1000,
  get jwtSecret() {
    validateAuthConfig();
    return env.jwtSecret;
  },
  getCookieOptions() {
    return {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: this.cookieMaxAgeMs,
    };
  },
  getClearCookieOptions() {
    return {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax',
      path: '/',
    };
  },
};
