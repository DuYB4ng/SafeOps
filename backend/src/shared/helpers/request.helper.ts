import type { Request } from 'express';
import { CORRELATION_ID_HEADER } from '../constants/app.constants';

export type RequestWithId = Request & { id?: string | number };

export function getRequestId(request: RequestWithId): string {
  if (typeof request.id === 'string' && request.id.trim().length > 0) {
    return request.id;
  }
  const headerValue = request.headers[CORRELATION_ID_HEADER];
  if (typeof headerValue === 'string' && headerValue.trim().length > 0) {
    return headerValue.trim();
  }
  if (Array.isArray(headerValue) && headerValue[0]?.trim()) {
    return headerValue[0].trim();
  }
  return '';
}
