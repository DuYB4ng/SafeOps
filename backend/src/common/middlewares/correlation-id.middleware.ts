import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { v7 as uuidv7 } from 'uuid';
import { CORRELATION_ID_HEADER } from '../../shared/constants/app.constants';
import { getRequestId, type RequestWithId } from '../../shared/helpers/request.helper';

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: RequestWithId, res: Response, next: NextFunction): void {
    const requestId = getRequestId(req) || uuidv7();
    req.id = requestId;
    req.headers[CORRELATION_ID_HEADER] = requestId;
    res.setHeader(CORRELATION_ID_HEADER, requestId);
    next();
  }
}
