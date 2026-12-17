import api from './api';

function notifyDataChanged() {
  window.dispatchEvent(new Event('cloudvault:data-changed'));
}

export async function searchUsersByEmail(query) {
  const response = await api.get('/shares/users/search', {
    params: { q: query },
  });
  return response.data;
}

export async function shareFileWithUser({ fileId, email, permission = 'viewer' }) {
  const response = await api.post('/shares', { fileId, email, permission });
  notifyDataChanged();
  return response.data;
}

export async function updateSharePermission(shareId, permission) {
  const response = await api.patch(`/shares/${shareId}`, { permission });
  notifyDataChanged();
  return response.data;
}

export async function revokeUserShare(shareId) {
  const response = await api.delete(`/shares/${shareId}`);
  notifyDataChanged();
  return response.data;
}

export async function getFileShares(fileId) {
  const response = await api.get(`/shares/file/${fileId}`);
  return response.data;
}

export async function getSharedWithMe({
  search = '',
  page = 1,
  limit = 15,
  sortBy = 'sharedAt',
  sortOrder = 'desc',
} = {}) {
  const params = { page, limit, sortBy, sortOrder };
  if (search) params.search = search;

  const response = await api.get('/shares/received', { params });
  return response.data;
}

export async function getSharedByMe({
  search = '',
  page = 1,
  limit = 15,
  sortOrder = 'desc',
  shareType = 'all',
} = {}) {
  const params = { page, limit, sortOrder, shareType };
  if (search) params.search = search;

  const response = await api.get('/shares/sent', { params });
  return response.data;
}

export async function createShareLink({ fileId, expiresAt = null, password = '' }) {
  const payload = { fileId };
  if (expiresAt) payload.expiresAt = expiresAt;
  if (password) payload.password = password;

  const response = await api.post('/shares/link', payload);
  notifyDataChanged();
  return response.data;
}

export async function revokeShareLink(linkId) {
  const response = await api.delete(`/shares/link/${linkId}`);
  notifyDataChanged();
  return response.data;
}

export async function getPublicShareInfo(token) {
  const response = await api.get(`/shares/link/${encodeURIComponent(token)}`);
  return response.data;
}

export async function verifyPublicSharePassword(token, password) {
  const response = await api.post(`/shares/link/${encodeURIComponent(token)}/verify`, {
    password,
  });
  return response.data;
}

export async function fetchPublicSharePreviewBlobUrl(token) {
  const response = await api.get(`/shares/link/${encodeURIComponent(token)}/preview`, {
    responseType: 'blob',
    timeout: 60000,
  });
  return URL.createObjectURL(response.data);
}

export async function downloadPublicShareFile(token, originalName) {
  const response = await api.get(`/shares/link/${encodeURIComponent(token)}/download`, {
    responseType: 'blob',
    timeout: 60000,
  });

  const blobUrl = URL.createObjectURL(response.data);
  try {
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = originalName || 'shared-file';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  }
}
