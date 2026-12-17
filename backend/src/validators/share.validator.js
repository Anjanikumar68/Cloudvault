import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_PERMISSIONS = new Set(['viewer', 'editor']);

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function validateShareObjectId(id, label = 'share ID') {
  if (typeof id !== 'string' || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}.`);
  }
  return id;
}

export function validateCreateUserShareInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  const fileId = validateShareObjectId(body.fileId, 'file ID');

  if (typeof body.email !== 'string' || !body.email.trim()) {
    throw new ApiError(400, 'Recipient email is required.');
  }
  const email = body.email.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_REGEX.test(email)) {
    throw new ApiError(400, 'Please provide a valid recipient email address.');
  }

  const permission = body.permission ?? 'viewer';
  if (typeof permission !== 'string' || !ALLOWED_PERMISSIONS.has(permission)) {
    throw new ApiError(400, 'Permission must be either "viewer" or "editor".');
  }

  return { fileId, email, permission };
}

export function validateUpdateSharePermissionInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  if (typeof body.permission !== 'string' || !ALLOWED_PERMISSIONS.has(body.permission)) {
    throw new ApiError(400, 'Permission must be either "viewer" or "editor".');
  }

  return body.permission;
}

export function validateCreateShareLinkInput(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(400, 'Invalid request payload.');
  }

  const fileId = validateShareObjectId(body.fileId, 'file ID');

  let expiresAt = null;
  if (body.expiresAt !== undefined && body.expiresAt !== null && body.expiresAt !== '') {
    const parsedDate = new Date(body.expiresAt);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new ApiError(400, 'Invalid expiration date.');
    }
    if (parsedDate <= new Date()) {
      throw new ApiError(400, 'Expiration date must be in the future.');
    }
    expiresAt = parsedDate;
  }

  let password = null;
  if (body.password !== undefined && body.password !== null && body.password !== '') {
    if (typeof body.password !== 'string') {
      throw new ApiError(400, 'Invalid link password format.');
    }
    if (body.password.length < 4 || body.password.length > 128) {
      throw new ApiError(400, 'Link password must be between 4 and 128 characters.');
    }
    password = body.password;
  }

  return { fileId, expiresAt, password };
}

export function validateListSharesQuery(query) {
  const {
    search,
    page = '1',
    limit = '20',
    sortBy = 'sharedAt',
    sortOrder = 'desc',
    shareType = 'all',
  } = query || {};

  let normalizedSearch = '';
  if (typeof search === 'string' && search.trim()) {
    normalizedSearch = search.trim().slice(0, 255);
  }

  const parsedPage = Math.max(1, Number.parseInt(String(page), 10) || 1);
  const parsedLimit = Math.min(100, Math.max(1, Number.parseInt(String(limit), 10) || 20));
  const sortDirection = sortOrder === 'asc' ? 1 : -1;

  const allowedTypes = new Set(['all', 'user', 'link']);
  const normalizedType = allowedTypes.has(shareType) ? shareType : 'all';

  return {
    search: normalizedSearch,
    page: parsedPage,
    limit: parsedLimit,
    sortBy,
    sortDirection,
    shareType: normalizedType,
  };
}
