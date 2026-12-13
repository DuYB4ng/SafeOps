import { apiClient } from '@/services/auth.service';

export async function uploadEvidence(file: File): Promise<string> {
  const body = new FormData();
  body.set('file', file);
  const { id } = await apiClient.request<{ id: string }>('/uploads', {
    method: 'POST',
    body,
    notify: false,
  });
  return id;
}
