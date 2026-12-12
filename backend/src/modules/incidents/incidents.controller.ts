import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import {
  ChangeIncidentPriorityDto,
  CloseIncidentDto,
  CreateIncidentDto,
  IncidentQueryDto,
  IncidentReasonDto,
  IncidentVersionDto,
  UpdateIncidentDto,
} from './dto/incident.dto';
import { IncidentsReadService } from './incidents-read.service';
import { IncidentsService } from './incidents.service';

@ApiTags('incidents')
@ApiBearerAuth()
@ApiResponse({ status: 400, description: 'VALIDATION_FAILED' })
@ApiResponse({ status: 401, description: 'UNAUTHORIZED' })
@ApiResponse({ status: 403, description: 'FORBIDDEN_ROLE / FORBIDDEN_SCOPE' })
@ApiResponse({ status: 404, description: 'NOT_FOUND (including soft-deleted)' })
@ApiResponse({ status: 409, description: 'INVALID_TRANSITION / CONCURRENT_MODIFICATION' })
@ApiResponse({
  status: 422,
  description: 'REASON_REQUIRED / RESOLUTION_REQUIRED / MISSING_CLASSIFICATION',
})
@Controller('incidents')
export class IncidentsController {
  constructor(
    private readonly incidents: IncidentsService,
    private readonly read: IncidentsReadService,
  ) {}

  @Get()
  @ApiOkResponse({ description: 'Scoped paginated Incident list; global envelope + meta.' })
  list(@Query() query: IncidentQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.incidents.safe(() => this.read.list(query, actor));
  }

  @Post()
  @Roles(UserRole.OPERATOR, UserRole.COMMANDER)
  @ApiCreatedResponse({
    description: 'NEW Incident with version and allowedActions; global envelope.',
  })
  create(@Body() input: CreateIncidentDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.incidents.create(input, actor);
  }

  @Get(':id/logs')
  @Roles(UserRole.OPERATOR, UserRole.COMMANDER, UserRole.ADMIN, UserRole.RESPONDER)
  @ApiOkResponse({
    description: 'Internal chronological timeline; RESPONDER active-unit scope required.',
  })
  timeline(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.incidents.safe(() => this.read.timeline(id, actor));
  }

  @Get(':id')
  @ApiOkResponse({
    description: 'Scoped, BR-09-redacted detail, attachments, dispatches and allowedActions.',
  })
  detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.incidents.safe(() => this.read.detail(id, actor));
  }

  @Patch(':id')
  @Roles(UserRole.OPERATOR, UserRole.COMMANDER)
  @ApiOkResponse({ description: 'Updated detail and incremented version.' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateIncidentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.incidents.update(id, input, actor);
  }

  @Patch(':id/priority')
  @Roles(UserRole.OPERATOR, UserRole.COMMANDER)
  @ApiOkResponse({ description: 'Priority changed with mandatory reason and expected version.' })
  priority(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ChangeIncidentPriorityDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.incidents.changePriority(id, input, actor);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @Roles(UserRole.OPERATOR, UserRole.COMMANDER)
  @ApiOkResponse({ description: 'NEW -> CONFIRMED.' })
  confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: IncidentVersionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.incidents.confirm(id, input, actor);
  }

  @Post(':id/close')
  @HttpCode(200)
  @Roles(UserRole.OPERATOR, UserRole.COMMANDER)
  @ApiOkResponse({ description: 'RESOLVED -> CLOSED, requires resolutionNote.' })
  close(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CloseIncidentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.incidents.close(id, input, actor);
  }

  @Post(':id/reopen')
  @HttpCode(200)
  @Roles(UserRole.COMMANDER)
  @ApiOkResponse({
    description: 'RESOLVED/CLOSED -> CONFIRMED, requires reason; SLA history retained.',
  })
  reopen(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: IncidentReasonDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.incidents.reopen(id, input, actor);
  }
}
