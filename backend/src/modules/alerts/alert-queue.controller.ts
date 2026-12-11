import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { AlertQueueService } from './alert-queue.service';
import { AlertQueueQueryDto } from './dto/alert-queue-query.dto';

@ApiTags('alerts')
@ApiBearerAuth()
@Controller('alerts')
@Roles(UserRole.OPERATOR, UserRole.COMMANDER)
export class AlertQueueController {
  constructor(private readonly queue: AlertQueueService) {}

  @Get()
  list(@Query() query: AlertQueueQueryDto) {
    return this.queue.list(query);
  }
}
