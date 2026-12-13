import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { AlertIntakeService } from './alert-intake.service';
import { CreateManualAlertDto } from './dto/create-manual-alert.dto';

@ApiTags('alerts')
@ApiBearerAuth()
@Controller('alerts')
export class ManualAlertsController {
  constructor(private readonly alerts: AlertIntakeService) {}

  @Post('manual')
  @Roles(UserRole.OPERATOR, UserRole.COMMANDER)
  create(@CurrentUser() user: AuthenticatedUser, @Body() input: CreateManualAlertDto) {
    return this.alerts.createManual(user, input);
  }
}
