import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { map, Observable } from 'rxjs';
import { getRequestId, type RequestWithId } from '../../shared/helpers/request.helper';

export interface PaginatedResult<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

@Injectable()
export class TransformInterceptor implements NestInterceptor<unknown, unknown> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<RequestWithId>();
    const requestId = getRequestId(request);

    return next.handle().pipe(
      map((result: unknown) => {
        if (result instanceof StreamableFile) return result;
        const timestamp = new Date().toISOString();
        if (result && typeof result === 'object' && 'data' in result && 'meta' in result) {
          return {
            success: true,
            statusCode: response.statusCode,
            data: result.data,
            meta: result.meta,
            timestamp,
            requestId,
          };
        }
        return {
          success: true,
          statusCode: response.statusCode,
          data: result,
          timestamp,
          requestId,
        };
      }),
    );
  }
}
