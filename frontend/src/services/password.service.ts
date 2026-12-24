import { createApiClient } from './api-client';
import { authService } from './auth.service';

// Session invalidation can arrive before the successful HTTP response. Do not apply
// a session revision assertion to these requests, and never retry on network errors.
const client = createApiClient({
  baseUrl: '/api/auth',
  getAccessToken: () => authService.session.getSnapshot().accessToken,
  refreshAccessToken: authService.refresh,
});
const post = (body: object) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const passwordApi = {
  forgot: (email: string) =>
    client.request<{ accepted: true }>('/forgot-password', {
      ...post({ email }),
      auth: false,
    }),
  reset: async (token: string, newPassword: string) => {
    await client.request('/reset-password', { ...post({ token, newPassword }), auth: false });
    authService.session.clear();
  },
  change: async (currentPassword: string, newPassword: string) => {
    await client.request('/change-password', post({ currentPassword, newPassword }));
    authService.session.clear();
  },
  adminReset: (id: string, currentPassword: string, newPassword: string) =>
    authService.api.request(`/users/${encodeURIComponent(id)}/reset-password`, {
      ...post({ currentPassword, newPassword }),
      notify: false,
    }),
};
