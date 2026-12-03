import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import {
  ChangeRoleDto,
  ChangeUserStatusDto,
  CreateUserDto,
  UpdateUserDto,
  UserQueryDto,
} from './dto/admin-user.dto';
import { UsersAdminService } from './users-admin.service';

@ApiTags('users')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersAdminService) {}

  @Get()
  list(@Query() query: UserQueryDto) {
    return this.users.list(query);
  }

  @Get('unit-options')
  unitOptions() {
    return this.users.unitOptions();
  }

  @Post()
  create(@Body() body: CreateUserDto) {
    return this.users.create(body);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.detail(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateUserDto) {
    return this.users.update(id, body);
  }

  @Patch(':id/role')
  role(@Param('id', ParseUUIDPipe) id: string, @Body() body: ChangeRoleDto) {
    return this.users.changeRole(id, body);
  }

  @Patch(':id/status')
  status(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.users.changeStatus(id, body, actor.id);
  }
}
