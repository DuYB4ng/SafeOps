import { HttpException, HttpStatus } from '@nestjs/common';

class BusinessError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string) {
    super({ code, message }, status);
  }
}

export class InvalidTransitionError extends BusinessError {
  constructor(from: string, to: string) {
    super(
      HttpStatus.CONFLICT,
      'INVALID_TRANSITION',
      `Không thể chuyển trạng thái từ ${from} sang ${to}.`,
    );
  }
}

export class ConcurrentModificationError extends BusinessError {
  constructor() {
    super(
      HttpStatus.CONFLICT,
      'CONCURRENT_MODIFICATION',
      'Dữ liệu đã thay đổi. Vui lòng tải lại và thử lại.',
    );
  }
}

export class ReasonRequiredError extends BusinessError {
  constructor() {
    super(HttpStatus.UNPROCESSABLE_ENTITY, 'REASON_REQUIRED', 'Vui lòng nhập lý do.');
  }
}

export class ResolutionRequiredError extends BusinessError {
  constructor() {
    super(HttpStatus.UNPROCESSABLE_ENTITY, 'RESOLUTION_REQUIRED', 'Vui lòng nhập kết quả xử lý.');
  }
}

export class MissingClassificationError extends BusinessError {
  constructor() {
    super(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'MISSING_CLASSIFICATION',
      'Thiếu thông tin phân loại sự cố.',
    );
  }
}

export class UnitNotAvailableError extends BusinessError {
  constructor() {
    super(HttpStatus.CONFLICT, 'UNIT_NOT_AVAILABLE', 'Lực lượng hiện không sẵn sàng.');
  }
}

export class UnitHasActiveDispatchError extends BusinessError {
  constructor() {
    super(
      HttpStatus.CONFLICT,
      'UNIT_HAS_ACTIVE_DISPATCH',
      'Lực lượng đang có lệnh điều phối hoạt động.',
    );
  }
}

export class IncidentNotDispatchableError extends BusinessError {
  constructor() {
    super(
      HttpStatus.CONFLICT,
      'INCIDENT_NOT_DISPATCHABLE',
      'Sự cố hiện không thể giao lệnh điều phối.',
    );
  }
}

export class ForbiddenScopeError extends BusinessError {
  constructor() {
    super(HttpStatus.FORBIDDEN, 'FORBIDDEN_SCOPE', 'Bạn không có quyền truy cập tài nguyên này.');
  }
}
