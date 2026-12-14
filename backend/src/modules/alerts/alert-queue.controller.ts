import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { AlertQueueService } from './alert-queue.service';
import { AlertQueueQueryDto } from './dto/alert-queue-query.dto';

@ApiTags('alerts')
@ApiBearerAuth()
@Controller('alerts')
@Roles(UserRole.OPERATOR, UserRole.COMMANDER)
export class AlertQueueController {
  constructor(private readonly queue: AlertQueueService) {}

  @Get()
  list(@Query() query: AlertQueueQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.queue.list(query, actor);
  }

  @Get(':id/check-duplicate')
  checkDuplicate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.queue.checkDuplicate(id, actor);
  }
}
