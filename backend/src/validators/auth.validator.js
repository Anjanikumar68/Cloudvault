import { ApiError } from '../utils/ApiError.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 80;
const MIN_NAME_LENGTH = 2;
const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Validates and normalizes registration input.
 * Deliberately ignores any client-supplied role or status fields.
 */
export function validateRegisterInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  const { name, email, password } = body;
  const errors = [];

  if (typeof name !== 'string' || !name.trim()) {
    errors.push({ field: 'name', message: 'Full name is required.' });
  } else {
    const trimmedName = name.trim();
    if (trimmedName.length < MIN_NAME_LENGTH) {
      errors.push({ field: 'name', message: `Name must be at least ${MIN_NAME_LENGTH} characters.` });
    } else if (trimmedName.length > MAX_NAME_LENGTH) {
      errors.push({ field: 'name', message: `Name must not exceed ${MAX_NAME_LENGTH} characters.` });
    }
  }

  if (typeof email !== 'string' || !email.trim()) {
    errors.push({ field: 'email', message: 'Email address is required.' });
  } else {
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(normalizedEmail)) {
      errors.push({ field: 'email', message: 'Please provide a valid email address.' });
    }
  }

  if (typeof password !== 'string' || !password) {
    errors.push({ field: 'password', message: 'Password is required.' });
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    errors.push({
      field: 'password',
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    });
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.push({
      field: 'password',
      message: `Password must not exceed ${MAX_PASSWORD_LENGTH} characters.`,
    });
  } else if (!password.trim()) {
    errors.push({ field: 'password', message: 'Password cannot be blank spaces.' });
  }

  if (errors.length > 0) {
    throw new ApiError(400, errors[0].message, errors);
  }

  return {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password,
  };
}

/**
 * Validates and normalizes login credentials.
 */
export function validateLoginInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  const { email, password } = body;
  const errors = [];

  if (typeof email !== 'string' || !email.trim()) {
    errors.push({ field: 'email', message: 'Email address is required.' });
  } else {
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(normalizedEmail)) {
      errors.push({ field: 'email', message: 'Please provide a valid email address.' });
    }
  }

  if (typeof password !== 'string' || password.length === 0) {
    errors.push({ field: 'password', message: 'Password is required.' });
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.push({ field: 'password', message: 'Invalid email or password.' });
  }

  if (errors.length > 0) {
    throw new ApiError(400, errors[0].message, errors);
  }

  return {
    email: email.trim().toLowerCase(),
    password,
  };
}

/**
 * Validates profile update payload (name and optional avatar URL).
 * Ignores email, role, or status tampering.
 */
export function validateUpdateProfileInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  const errors = [];
  const { name, avatar } = body;

  if (typeof name !== 'string' || !name.trim()) {
    errors.push({ field: 'name', message: 'Full name is required.' });
  } else {
    const trimmedName = name.trim();
    if (trimmedName.length < MIN_NAME_LENGTH) {
      errors.push({ field: 'name', message: `Name must be at least ${MIN_NAME_LENGTH} characters.` });
    } else if (trimmedName.length > MAX_NAME_LENGTH) {
      errors.push({ field: 'name', message: `Name must not exceed ${MAX_NAME_LENGTH} characters.` });
    }
  }

  let normalizedAvatar;
  if (avatar !== undefined) {
    if (typeof avatar !== 'string') {
      errors.push({ field: 'avatar', message: 'Avatar must be a valid URL string.' });
    } else {
      const trimmedAvatar = avatar.trim();
      if (trimmedAvatar.length > 500) {
        errors.push({ field: 'avatar', message: 'Avatar URL must not exceed 500 characters.' });
      } else if (
        trimmedAvatar &&
        !/^https?:\/\//i.test(trimmedAvatar)
      ) {
        errors.push({ field: 'avatar', message: 'Avatar URL must start with http:// or https://.' });
      } else {
        normalizedAvatar = trimmedAvatar;
      }
    }
  }

  if (errors.length > 0) {
    throw new ApiError(400, errors[0].message, errors);
  }

  const result = { name: name.trim() };
  if (normalizedAvatar !== undefined) {
    result.avatar = normalizedAvatar;
  }
  return result;
}

/**
 * Validates password change payload.
 */
export function validateChangePasswordInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  const { currentPassword, newPassword, confirmPassword } = body;
  const errors = [];

  if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
    errors.push({ field: 'currentPassword', message: 'Current password is required.' });
  } else if (currentPassword.length > MAX_PASSWORD_LENGTH) {
    errors.push({ field: 'currentPassword', message: 'Current password is invalid.' });
  }

  if (typeof newPassword !== 'string' || !newPassword) {
    errors.push({ field: 'newPassword', message: 'New password is required.' });
  } else if (newPassword.length < MIN_PASSWORD_LENGTH) {
    errors.push({
      field: 'newPassword',
      message: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    });
  } else if (newPassword.length > MAX_PASSWORD_LENGTH) {
    errors.push({
      field: 'newPassword',
      message: `New password must not exceed ${MAX_PASSWORD_LENGTH} characters.`,
    });
  } else if (!newPassword.trim()) {
    errors.push({ field: 'newPassword', message: 'New password cannot be blank spaces.' });
  } else if (typeof currentPassword === 'string' && newPassword === currentPassword) {
    errors.push({
      field: 'newPassword',
      message: 'New password must be different from your current password.',
    });
  }

  if (confirmPassword !== undefined) {
    if (typeof confirmPassword !== 'string' || confirmPassword !== newPassword) {
      errors.push({ field: 'confirmPassword', message: 'New passwords do not match.' });
    }
  }

  if (errors.length > 0) {
    throw new ApiError(400, errors[0].message, errors);
  }

  return {
    currentPassword,
    newPassword,
  };
}
