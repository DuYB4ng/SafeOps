import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { AlertActionsService } from './alert-actions.service';
import { DISMISS_ALERT_TRANSITION } from './alert-transitions';
import { DismissAlertDto } from './dto/dismiss-alert.dto';

@ApiTags('alerts')
@ApiBearerAuth()
@Controller('alerts')
export class AlertActionsController {
  constructor(private readonly actions: AlertActionsService) {}

  @Post(':id/dismiss')
  @HttpCode(HttpStatus.OK)
  @Roles(...DISMISS_ALERT_TRANSITION.roles)
  dismiss(@Param('id', ParseUUIDPipe) id: string, @Body() input: DismissAlertDto) {
    return this.actions.dismiss(id, input.reason);
  }
}
