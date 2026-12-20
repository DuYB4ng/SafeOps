import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { DispatchStatus as D, UserRole as R } from '../../common/enums';
import { AuthenticatedUser } from '../auth/types/authenticated-user';
import { DispatchService } from './dispatch.service';
import {
  CreateDispatchDto,
  DispatchReasonDto,
  DispatchVersionDto,
  DoneDispatchDto,
  MyTasksQueryDto,
} from './dto/dispatch.dto';

@ApiTags('dispatches')
@ApiBearerAuth()
@Controller('dispatches')
export class DispatchController {
  constructor(private readonly dispatches: DispatchService) {}

  @Post()
  @Roles(R.OPERATOR, R.COMMANDER)
  create(@Body() input: CreateDispatchDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.dispatches.create(input, actor);
  }

  @Get('my-tasks')
  @Roles(R.RESPONDER)
  tasks(@Query() query: MyTasksQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.dispatches.myTasks(query, actor);
  }

  @Get(':id')
  @Roles(R.OPERATOR, R.COMMANDER, R.RESPONDER)
  detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.dispatches.detail(id, actor);
  }

  @Post(':id/accept')
  @HttpCode(200)
  @Roles(R.RESPONDER)
  accept(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: DispatchVersionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.dispatches.change(id, D.ACCEPTED, input, actor);
  }

  @Post(':id/decline')
  @HttpCode(200)
  @Roles(R.RESPONDER)
  decline(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: DispatchReasonDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.dispatches.change(id, D.DECLINED, input, actor);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles(R.OPERATOR, R.COMMANDER)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: DispatchReasonDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.dispatches.change(id, D.CANCELLED, input, actor);
  }

  @Post(':id/en-route')
  @HttpCode(200)
  @Roles(R.RESPONDER)
  enRoute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: DispatchVersionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.dispatches.change(id, D.EN_ROUTE, input, actor);
  }

  @Post(':id/on-scene')
  @HttpCode(200)
  @Roles(R.RESPONDER)
  onScene(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: DispatchVersionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.dispatches.change(id, D.ON_SCENE, input, actor);
  }

  @Post(':id/done')
  @HttpCode(200)
  @Roles(R.RESPONDER)
  done(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: DoneDispatchDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.dispatches.change(id, D.DONE, input, actor);
  }
}
