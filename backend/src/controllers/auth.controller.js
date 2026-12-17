import { authConfig } from '../config/auth.js';
import {
  changeUserPassword,
  loginUser,
  registerUser,
  updateUserProfile,
} from '../services/auth.service.js';
import {
  validateChangePasswordInput,
  validateLoginInput,
  validateRegisterInput,
  validateUpdateProfileInput,
} from '../validators/auth.validator.js';

/**
 * POST /api/auth/register
 */
export async function register(req, res, next) {
  try {
    const validated = validateRegisterInput(req.body);
    const { user, token } = await registerUser(validated);

    res.cookie(authConfig.cookieName, token, authConfig.getCookieOptions());

    return res.status(201).json({
      success: true,
      message: 'Account created successfully',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/login
 */
export async function login(req, res, next) {
  try {
    const validated = validateLoginInput(req.body);
    const { user, token } = await loginUser(validated);

    res.cookie(authConfig.cookieName, token, authConfig.getCookieOptions());

    return res.status(200).json({
      success: true,
      message: 'Logged in successfully',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/logout
 */
export function logout(_req, res) {
  res.clearCookie(authConfig.cookieName, authConfig.getClearCookieOptions());

  return res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
}

/**
 * GET /api/auth/me
 */
export function getMe(req, res) {
  return res.status(200).json({
    success: true,
    message: 'Authenticated user retrieved',
    data: { user: req.user },
  });
}

/**
 * PATCH /api/auth/profile
 */
export async function updateProfile(req, res, next) {
  try {
    const validated = validateUpdateProfileInput(req.body);
    const user = await updateUserProfile({
      userId: req.user.id,
      ...validated,
    });

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/auth/password
 */
export async function changePassword(req, res, next) {
  try {
    const validated = validateChangePasswordInput(req.body);
    const { user, token } = await changeUserPassword({
      userId: req.user.id,
      ...validated,
    });

    res.cookie(authConfig.cookieName, token, authConfig.getCookieOptions());

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
}
