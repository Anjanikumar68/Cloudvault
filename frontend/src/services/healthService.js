import api from './api';

/**
 * Fetches API health status from GET /api/health.
 */
export async function checkApiHealth() {
  const response = await api.get('/health');
  return response.data;
}
