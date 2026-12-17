import api from './api';

function notifyDataChanged() {
  window.dispatchEvent(new Event('cloudvault:data-changed'));
}

export async function getTrashItems({
  type = 'all',
  page = 1,
  limit = 20,
  search = '',
  sortOrder = 'desc',
} = {}) {
  const params = { page, limit, sortOrder };
  if (search) params.search = search;

  if (type === 'files') {
    const response = await api.get('/trash/files', { params });
    return {
      ...response.data,
      data: {
        items: response.data?.data?.files ?? [],
        pagination: response.data?.data?.pagination ?? { page: 1, total: 0, totalPages: 1, hasMore: false },
      },
    };
  }

  if (type === 'folders') {
    const response = await api.get('/trash/folders', { params });
    return {
      ...response.data,
      data: {
        items: response.data?.data?.folders ?? [],
        pagination: response.data?.data?.pagination ?? { page: 1, total: 0, totalPages: 1, hasMore: false },
      },
    };
  }

  const response = await api.get('/trash', { params });
  return response.data;
}

export async function restoreTrashFile(fileId) {
  const response = await api.post(`/trash/files/${fileId}/restore`);
  notifyDataChanged();
  return response.data;
}

export async function restoreTrashFolder(folderId) {
  const response = await api.post(`/trash/folders/${folderId}/restore`);
  notifyDataChanged();
  return response.data;
}

export async function permanentDeleteTrashFile(fileId) {
  const response = await api.delete(`/trash/files/${fileId}/permanent`);
  notifyDataChanged();
  return response.data;
}

export async function permanentDeleteTrashFolder(folderId) {
  const response = await api.delete(`/trash/folders/${folderId}/permanent`);
  notifyDataChanged();
  return response.data;
}

export async function emptyTrash() {
  const response = await api.delete('/trash/empty');
  notifyDataChanged();
  return response.data;
}
