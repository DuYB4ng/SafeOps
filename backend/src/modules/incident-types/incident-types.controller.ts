import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import {
  CreateIncidentTypeDto,
  IncidentTypeQueryDto,
  UpdateIncidentTypeDto,
} from './dto/incident-type.dto';
import { IncidentTypesService } from './incident-types.service';

@ApiTags('incident-types')
@ApiBearerAuth()
@Controller('incident-types')
export class IncidentTypesController {
  constructor(private readonly types: IncidentTypesService) {}

  @Get()
  list(@Query() query: IncidentTypeQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.types.list(query, user.role);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.types.detail(id, user.role);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  create(@Body() body: CreateIncidentTypeDto) {
    return this.types.create(body);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateIncidentTypeDto) {
    return this.types.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(UserRole.ADMIN)
  deactivate(@Param('id', ParseUUIDPipe) id: string) {
    return this.types.deactivate(id);
  }
}
