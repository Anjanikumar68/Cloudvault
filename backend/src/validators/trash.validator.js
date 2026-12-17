import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

const MAX_SEARCH_LENGTH = 255;

export function validateTrashObjectId(id, label = 'item ID') {
  if (typeof id !== 'string' || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}.`);
  }
  return id;
}

export function validateTrashListQuery(query) {
  const {
    search,
    page = '1',
    limit = '20',
    sortOrder = 'desc',
  } = query || {};

  let normalizedSearch = '';
  if (typeof search === 'string' && search.trim()) {
    normalizedSearch = search.trim().slice(0, MAX_SEARCH_LENGTH);
  }

  const parsedPage = Math.max(1, Number.parseInt(String(page), 10) || 1);
  const parsedLimit = Math.min(100, Math.max(1, Number.parseInt(String(limit), 10) || 20));
  const sortDirection = sortOrder === 'asc' ? 1 : -1;

  return {
    search: normalizedSearch,
    page: parsedPage,
    limit: parsedLimit,
    sortDirection,
  };
}
