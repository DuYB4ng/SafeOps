import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { OptimisticLockVersionMismatchError, QueryFailedError } from 'typeorm';
import { responseLogContext, workflowLogContext } from '../../shared/helpers/http-log-context';
import { getRequestId, type RequestWithId } from '../../shared/helpers/request.helper';

const ERROR_CODES: Record<number, string> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN_ROLE',
  404: 'NOT_FOUND',
  409: 'INVALID_TRANSITION',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'RATE_LIMIT_EXCEEDED',
  500: 'INTERNAL_SERVER_ERROR',
  503: 'SERVICE_UNAVAILABLE',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<RequestWithId>();
    const requestId = getRequestId(request);
    const isProduction = process.env.NODE_ENV === 'production';

    let statusCode: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let error: string = ERROR_CODES[500];
    let message: string | string[] = 'Internal server error';

    if (exception instanceof OptimisticLockVersionMismatchError) {
      statusCode = HttpStatus.CONFLICT;
      error = 'CONCURRENT_MODIFICATION';
      message = 'The resource was modified concurrently. Reload and retry.';
    } else if (exception instanceof QueryFailedError) {
      statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
      error = 'DATABASE_ERROR';
      message = isProduction ? 'Database operation failed' : exception.message;
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      error = ERROR_CODES[statusCode] ?? 'HTTP_ERROR';
      if (statusCode < 500 || statusCode === 503) {
        const body = exception.getResponse();
        if (typeof body === 'string') {
          message = body;
        } else {
          const payload = body as {
            code?: string;
            error?: string;
            message?: string | string[];
          };
          const explicitCode = payload.code ?? payload.error;
          if (typeof explicitCode === 'string' && /^[A-Z][A-Z0-9_]*$/.test(explicitCode)) {
            error = explicitCode;
          }
          message = payload.message ?? exception.message;
        }
      }
    } else if (!isProduction && exception instanceof Error) {
      message = exception.message;
    }

    responseLogContext.set(response, {
      errorCode: error,
      ...(exception instanceof Error ? workflowLogContext.get(exception) : undefined),
    });

    if (statusCode >= 500) {
      const stackFrames =
        !isProduction && exception instanceof Error
          ? exception.stack?.split('\n').filter((line) => /^\s+at\s/.test(line))
          : undefined;
      this.logger.error(
        {
          errorCode: error,
          errorType: exception instanceof Error ? exception.constructor.name : undefined,
          stackFrames,
        },
        'HTTP exception',
      );
    }

    response.status(statusCode).json({
      success: false,
      statusCode,
      message,
      error,
      requestId,
      timestamp: new Date().toISOString(),
      path: request.path,
    });
  }
}
