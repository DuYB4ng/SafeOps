// docs/04-api/api-contract.md — mục 2: định dạng phản hồi chuẩn.
// Đồng bộ trực tiếp với TransformInterceptor & AllExceptionsFilter ở Backend.
export type ApiResponse<T> = {
  success: true;
  statusCode: number;
  data: T;
  timestamp: string;
  requestId: string;
};

export type PaginationMeta = {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type PaginatedData<T> = {
  data: T[];
  meta: PaginationMeta;
};

export type PaginatedResponse<T> = ApiResponse<T[]> & {
  meta: PaginationMeta;
};

export type ApiErrorResponse = {
  success: false;
  statusCode: number;
  message: string | string[];
  error: string;
  requestId?: string;
  timestamp: string;
  path: string;
  /** Tương thích ngược với các route proxy hoặc fixture cũ dùng trường `code`/`details`. */
  code?: string;
  details?: Record<string, unknown>;
};
