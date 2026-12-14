import type { ApiErrorResponse, ApiResponse, PaginatedData, PaginatedResponse } from '@/types/api';

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: ApiErrorResponse['details'],
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: BodyInit | null;
  auth?: boolean;
  notify?: boolean;
};

type ClientOptions = {
  baseUrl: string;
  fetcher?: typeof fetch;
  getAccessToken?: () => string | null;
  getRevision?: () => number;
  refreshAccessToken?: () => Promise<string>;
  onUnauthorized?: () => void;
  onError?: (error: ApiError) => void;
};

export function createApiClient(options: ClientOptions) {
  async function executeRaw(
    path: string,
    init: RequestOptions = {},
    readBlob = false,
  ): Promise<{
    status: number;
    payload: unknown;
  }> {
    const { auth = true, notify = true, ...requestInit } = init;
    // Only relative API paths are accepted so a caller cannot leak a Bearer token to another host.
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
      throw new ApiError(0, 'INVALID_API_PATH', 'Đường dẫn API không hợp lệ.');
    }
    const url = `${options.baseUrl.replace(/\/$/, '')}${path}`;
    const revision = options.getRevision?.();
    const assertCurrentSession = () => {
      if (auth && options.getRevision && revision !== options.getRevision()) {
        throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.');
      }
    };
    const token = auth ? options.getAccessToken?.() : null;
    const send = async (accessToken?: string | null) => {
      const headers = new Headers(requestInit.headers);
      if (auth) {
        headers.delete('Authorization');
        if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
      }
      return (options.fetcher ?? fetch)(url, {
        ...requestInit,
        headers,
        // Business API uses Bearer auth. HttpOnly refresh cookies stay on /api/auth.
        credentials: options.baseUrl === '/api/auth' ? 'same-origin' : 'omit',
        cache: 'no-store',
      });
    };
    try {
      let response = await send(token);
      let retried = false;
      assertCurrentSession();
      if (response.status === 401 && auth && options.refreshAccessToken) {
        const current = options.getAccessToken?.();
        const renewed = current && current !== token ? current : await options.refreshAccessToken();
        assertCurrentSession();
        response = await send(renewed);
        retried = true;
        assertCurrentSession();
      }
      if (response.status === 204 && response.ok) {
        return { status: 204, payload: undefined };
      }
      const payload: unknown =
        readBlob && response.ok ? await response.blob() : await response.json().catch(() => null);
      assertCurrentSession();
      if (!response.ok) {
        if (retried && response.status === 401) options.onUnauthorized?.();
        const error = payload as Partial<ApiErrorResponse> | null;
        const errorCode =
          typeof error?.error === 'string'
            ? error.error
            : typeof error?.code === 'string'
              ? error.code
              : 'HTTP_ERROR';
        const errorMessage = Array.isArray(error?.message)
          ? error.message.filter((item): item is string => typeof item === 'string').join('; ') ||
            `Yêu cầu thất bại (${response.status}).`
          : typeof error?.message === 'string'
            ? error.message
            : `Yêu cầu thất bại (${response.status}).`;
        throw new ApiError(
          response.status,
          errorCode,
          errorMessage,
          error?.details,
          typeof error?.requestId === 'string' ? error.requestId : undefined,
        );
      }
      return { status: response.status, payload };
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') throw cause;
      const error =
        cause instanceof ApiError
          ? cause
          : new ApiError(0, 'NETWORK_ERROR', 'Không thể kết nối máy chủ. Vui lòng thử lại.');
      if (notify && error.code !== 'SESSION_CHANGED') options.onError?.(error);
      throw error;
    }
  }

  async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
    const { status, payload } = await executeRaw(path, init);
    if (status === 204) return undefined as T;
    if (!payload || typeof payload !== 'object' || !('data' in payload)) {
      const error = new ApiError(status, 'INVALID_RESPONSE', 'Phản hồi từ máy chủ không hợp lệ.');
      if (init.notify !== false) options.onError?.(error);
      throw error;
    }
    return (payload as ApiResponse<T>).data;
  }

  async function requestPaginated<T>(
    path: string,
    init: RequestOptions = {},
  ): Promise<PaginatedData<T>> {
    const { status, payload } = await executeRaw(path, init);
    if (
      !payload ||
      typeof payload !== 'object' ||
      !('data' in payload) ||
      !Array.isArray((payload as PaginatedResponse<T>).data) ||
      !('meta' in payload) ||
      typeof (payload as PaginatedResponse<T>).meta !== 'object' ||
      !(payload as PaginatedResponse<T>).meta
    ) {
      const error = new ApiError(
        status,
        'INVALID_RESPONSE',
        'Phản hồi phân trang từ máy chủ không hợp lệ.',
      );
      if (init.notify !== false) options.onError?.(error);
      throw error;
    }
    const typed = payload as PaginatedResponse<T>;
    return { data: typed.data, meta: typed.meta };
  }

  async function requestBlob(path: string, init: RequestOptions = {}): Promise<Blob> {
    const { status, payload } = await executeRaw(path, init, true);
    if (!(payload instanceof Blob)) {
      throw new ApiError(status, 'INVALID_RESPONSE', 'Không thể đọc ảnh từ máy chủ.');
    }
    return payload;
  }

  return { request, requestPaginated, requestBlob };
}
