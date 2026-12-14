import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { AlertStatus } from '../../../common/enums';
import { PaginationQueryDto } from '../../../shared/dto/pagination-query.dto';

export class AlertQueueQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AlertStatus, default: AlertStatus.NEW })
  @IsOptional()
  @IsEnum(AlertStatus)
  status = AlertStatus.NEW;
}
