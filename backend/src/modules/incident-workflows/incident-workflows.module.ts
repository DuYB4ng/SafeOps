import { Body, Controller, HttpCode, Module, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { DispatchIncidentModule } from '../dispatch/dispatch-incident.service';
import { IncidentLogsModule } from '../incident-logs/incident-logs.module';
import { IncidentReasonDto } from '../incidents/dto/incident.dto';
import { IncidentsModule } from '../incidents/incidents.module';
import { UnitIncidentModule } from '../units/unit-incident.service';
import { UsersModule } from '../users/users.module';
import { IncidentCancellationService } from './incident-cancellation.service';

@ApiTags('incidents')
@ApiBearerAuth()
@Roles(UserRole.OPERATOR, UserRole.COMMANDER)
@Controller('incidents')
export class IncidentCancellationController {
  constructor(private readonly workflow: IncidentCancellationService) {}

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOkResponse({
    description:
      'Atomically cancels Incident and active Dispatches, releases eligible Units; requires reason.',
  })
  @ApiResponse({ status: 400, description: 'VALIDATION_FAILED' })
  @ApiResponse({ status: 401, description: 'UNAUTHORIZED' })
  @ApiResponse({ status: 403, description: 'FORBIDDEN_ROLE' })
  @ApiResponse({ status: 404, description: 'NOT_FOUND' })
  @ApiResponse({ status: 409, description: 'INVALID_TRANSITION / CONCURRENT_MODIFICATION' })
  @ApiResponse({ status: 422, description: 'REASON_REQUIRED' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: IncidentReasonDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.workflow.cancel(id, body, actor);
  }
}

@Module({
  imports: [
    IncidentsModule,
    DispatchIncidentModule,
    UnitIncidentModule,
    UsersModule,
    IncidentLogsModule,
  ],
  controllers: [IncidentCancellationController],
  providers: [IncidentCancellationService],
})
export class IncidentWorkflowsModule {}
