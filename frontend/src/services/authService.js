import api from './api';

export async function registerUser({ name, email, password }) {
  const response = await api.post('/auth/register', { name, email, password });
  return response.data;
}

export async function loginUser({ email, password }) {
  const response = await api.post('/auth/login', { email, password });
  return response.data;
}

export async function logoutUser() {
  const response = await api.post('/auth/logout');
  return response.data;
}

export async function getCurrentUser() {
  const response = await api.get('/auth/me');
  return response.data;
}

export async function updateProfileRequest({ name, avatar }) {
  const payload = { name };
  if (avatar !== undefined) {
    payload.avatar = avatar;
  }
  const response = await api.patch('/auth/profile', payload);
  return response.data;
}

export async function changePasswordRequest({ currentPassword, newPassword, confirmPassword }) {
  const response = await api.patch('/auth/password', {
    currentPassword,
    newPassword,
    confirmPassword,
  });
  return response.data;
}
