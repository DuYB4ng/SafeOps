import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole as R } from '../../common/enums';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import {
  CreateUnitDto,
  UnitQueryDto,
  UnitSuggestionsQueryDto,
  UpdateUnitDto,
  UpdateUnitLocationDto,
  UpdateUnitStatusDto,
} from './dto/unit.dto';
import { UnitsService } from './units.service';

@ApiTags('units')
@ApiBearerAuth()
@Controller('units')
export class UnitsController {
  constructor(private readonly units: UnitsService) {}
  @Get()
  @Roles(R.ADMIN, R.OPERATOR, R.COMMANDER)
  list(@Query() query: UnitQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.units.list(query, actor);
  }
  @Get('suggestions')
  @Roles(R.OPERATOR, R.COMMANDER)
  suggestions(@Query() query: UnitSuggestionsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.units.suggestions(query.incidentId, actor);
  }
  @Get(':id')
  @Roles(R.ADMIN, R.OPERATOR, R.COMMANDER, R.RESPONDER)
  detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.units.detail(id, actor);
  }
  @Post()
  @Roles(R.ADMIN, R.OPERATOR)
  create(@Body() body: CreateUnitDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.units.create(body, actor);
  }
  @Patch(':id')
  @Roles(R.ADMIN, R.OPERATOR)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUnitDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.units.update(id, body, actor);
  }
  @Patch(':id/status')
  @Roles(R.OPERATOR, R.COMMANDER, R.RESPONDER)
  status(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUnitStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.units.status(id, body, actor);
  }
  @Patch(':id/location')
  @Roles(R.OPERATOR, R.RESPONDER)
  location(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUnitLocationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.units.location(id, body, actor);
  }
}
