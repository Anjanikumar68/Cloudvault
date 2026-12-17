import bcrypt from 'bcryptjs';
import User from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import { sanitizeUser, signAuthToken } from '../utils/jwt.js';

// Pre-computed dummy hash for constant-time comparison when user does not exist.
const DUMMY_PASSWORD_HASH =
  '$2a$12$C6UzMDM.H6dfI/f/IKxGhu5M8sQn8QJQjR8sL4q9qY2p5x4R2a8xK';

/**
 * Registers a standard user account and issues an authentication JWT.
 */
export async function registerUser({ name, email, password }) {
  const existingUser = await User.findOne({ email }).lean();
  if (existingUser) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  try {
    const user = await User.create({
      name,
      email,
      password,
      role: 'user',
    });

    const token = signAuthToken(user);
    return {
      user: sanitizeUser(user),
      token,
    };
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(409, 'An account with this email already exists.');
    }
    throw error;
  }
}

/**
 * Authenticates a user with email and password and issues an authentication JWT.
 */
export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+password');

  if (!user) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Account is inactive. Please contact support.');
  }

  const token = signAuthToken(user);
  return {
    user: sanitizeUser(user),
    token,
  };
}

/**
 * Updates the authenticated user's profile fields (name and optional avatar).
 */
export async function updateUserProfile({ userId, name, avatar }) {
  const user = await User.findOne({ _id: userId, isActive: true });
  if (!user) {
    throw new ApiError(404, 'User account not found.');
  }

  user.name = name;
  if (avatar !== undefined) {
    user.avatar = avatar;
  }

  await user.save();
  return sanitizeUser(user);
}

/**
 * Verifies the user's current password and updates it to a new bcrypt-hashed password.
 */
export async function changeUserPassword({ userId, currentPassword, newPassword }) {
  const user = await User.findOne({ _id: userId, isActive: true }).select('+password');
  if (!user) {
    throw new ApiError(404, 'User account not found.');
  }

  const isCurrentValid = await user.comparePassword(currentPassword);
  if (!isCurrentValid) {
    throw new ApiError(401, 'Current password is incorrect.');
  }

  user.password = newPassword;
  await user.save();

  const token = signAuthToken(user);
  return {
    user: sanitizeUser(user),
    token,
  };
}
