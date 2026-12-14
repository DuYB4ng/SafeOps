import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { AlertActionsService } from './alert-actions.service';
import { ALERT_TRANSITIONS } from './alert-transitions';
import { DismissAlertDto } from './dto/dismiss-alert.dto';
import { ConfirmAlertDto, MergeAlertDto } from './dto/resolve-alert.dto';

@ApiTags('alerts')
@ApiBearerAuth()
@Controller('alerts')
export class AlertActionsController {
  constructor(private readonly actions: AlertActionsService) {}

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @Roles(...ALERT_TRANSITIONS.confirm.roles)
  confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ConfirmAlertDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.actions.confirm(id, input, actor);
  }

  @Post(':id/dismiss')
  @HttpCode(HttpStatus.OK)
  @Roles(...ALERT_TRANSITIONS.dismiss.roles)
  dismiss(@Param('id', ParseUUIDPipe) id: string, @Body() input: DismissAlertDto) {
    return this.actions.dismiss(id, input.reason);
  }

  @Post(':id/merge')
  @HttpCode(HttpStatus.OK)
  @Roles(...ALERT_TRANSITIONS.merge.roles)
  merge(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: MergeAlertDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.actions.merge(id, input.targetIncidentId, actor);
  }
}
