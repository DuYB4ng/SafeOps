import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import type { AuthenticatedUser } from '../auth/types/authenticated-user';
import { AlertsService } from './alerts.service';
import { CreateReporterAlertDto } from './dto/create-reporter-alert.dto';
import { MyReportsQueryDto } from './dto/my-reports-query.dto';

@ApiTags('alerts')
@ApiBearerAuth()
@Roles(UserRole.REPORTER)
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() input: CreateReporterAlertDto) {
    return this.alerts.createReport(user.id, input);
  }

  @Get('my-reports')
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: MyReportsQueryDto) {
    return this.alerts.myReports(user.id, query);
  }

  @Get(':id')
  @Roles(UserRole.REPORTER, UserRole.OPERATOR, UserRole.COMMANDER)
  detail(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.alerts.detail(user, id);
  }
}
