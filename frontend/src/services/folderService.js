import api from './api';

export async function createFolder({ name, parentFolderId = null }) {
  const response = await api.post('/folders', { name, parentFolderId });
  return response.data;
}

export async function getFolders({ parentFolderId, search } = {}) {
  const params = {};
  if (parentFolderId !== undefined) {
    params.parentFolderId = parentFolderId === null ? 'null' : parentFolderId;
  }
  if (search) {
    params.search = search;
  }

  const response = await api.get('/folders', { params });
  return response.data;
}

export async function getFolder(folderId) {
  const response = await api.get(`/folders/${folderId}`);
  return response.data;
}

export async function renameFolder(folderId, { name, parentFolderId }) {
  const payload = {};
  if (name !== undefined) payload.name = name;
  if (parentFolderId !== undefined) payload.parentFolderId = parentFolderId;

  const response = await api.patch(`/folders/${folderId}`, payload);
  return response.data;
}

export async function deleteFolder(folderId) {
  const response = await api.delete(`/folders/${folderId}`);
  return response.data;
}

export async function getDashboardStats() {
  const response = await api.get('/dashboard/stats');
  return response.data;
}
