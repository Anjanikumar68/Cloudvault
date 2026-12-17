import api from './api';

export async function uploadFiles({ files, folderId = null, onUploadProgress }) {
  const formData = new FormData();
  if (folderId) {
    formData.append('folderId', folderId);
  }
  for (const file of files) {
    formData.append('files', file);
  }

  if (import.meta.env.DEV) {
    console.debug('[CloudVault Upload] Before Axios POST /files/upload', {
      fileCount: files.length,
      fileNames: files.map((f) => f.name),
      folderId: folderId || null,
    });
  }

  try {
    const response = await api.post('/files/upload', formData, {
      timeout: 60000,
      onUploadProgress: (progressEvent) => {
        if (!onUploadProgress) return;
        const total = progressEvent.total || 0;
        const percent = total > 0 ? Math.min(100, Math.round((progressEvent.loaded * 100) / total)) : 0;
        onUploadProgress(percent);
      },
    });

    if (import.meta.env.DEV) {
      console.debug('[CloudVault Upload] Axios upload succeeded', {
        status: response.status,
        uploadedCount: response.data?.data?.files?.length ?? 0,
      });
    }

    window.dispatchEvent(new Event('cloudvault:data-changed'));
    return response.data;
  } catch (error) {
    if (import.meta.env.DEV) {
      console.debug('[CloudVault Upload] Axios upload failed', {
        status: error.status,
        message: error.message,
      });
    }
    throw error;
  }
}

export async function getFiles({
  folderId,
  search,
  page = 1,
  limit = 20,
  sortBy = 'createdAt',
  sortOrder = 'desc',
} = {}) {
  const params = { page, limit, sortBy, sortOrder };

  if (folderId !== undefined) {
    params.folderId = folderId === null ? 'null' : folderId;
  }
  if (search) {
    params.search = search;
  }

  const response = await api.get('/files', { params });
  return response.data;
}

export async function getFile(fileId) {
  const response = await api.get(`/files/${fileId}`);
  return response.data;
}

export async function downloadFile(fileId, originalName) {
  const response = await api.get(`/files/${fileId}/download`, {
    responseType: 'blob',
    timeout: 60000,
  });

  const blobUrl = URL.createObjectURL(response.data);
  try {
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = originalName || 'download';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  }
}

export async function fetchFilePreviewBlobUrl(fileId) {
  const response = await api.get(`/files/${fileId}/preview`, {
    responseType: 'blob',
    timeout: 60000,
  });
  return URL.createObjectURL(response.data);
}

export async function renameFile(fileId, originalName) {
  const response = await api.patch(`/files/${fileId}/rename`, { originalName });
  return response.data;
}

export async function moveFile(fileId, folderId) {
  const response = await api.patch(`/files/${fileId}/move`, { folderId });
  return response.data;
}

export async function deleteFile(fileId) {
  const response = await api.delete(`/files/${fileId}`);
  window.dispatchEvent(new Event('cloudvault:data-changed'));
  return response.data;
}
