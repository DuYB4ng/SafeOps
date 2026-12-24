import { Body, Controller, Header, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { ChangePasswordDto, ForgotPasswordDto, ResetPasswordDto } from './dto/password.dto';
import { PasswordService } from './password.service';
import { AuthenticatedUser } from './types/authenticated-user';

@ApiTags('passwords')
@Controller('auth')
export class PasswordController {
  constructor(private readonly passwords: PasswordService) {}

  @Post('change-password')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  change(@CurrentUser() actor: AuthenticatedUser, @Body() input: ChangePasswordDto) {
    return this.passwords.change(actor, input);
  }

  @Post('forgot-password')
  @Header('Cache-Control', 'no-store')
  @Public()
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  forgot(@Body() input: ForgotPasswordDto) {
    return this.passwords.forgot(input.email);
  }

  @Post('reset-password')
  @Header('Cache-Control', 'no-store')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  reset(@Body() input: ResetPasswordDto) {
    return this.passwords.reset(input);
  }
}

@ApiTags('users')
@Controller('users')
@ApiBearerAuth()
export class AdminPasswordController {
  constructor(private readonly passwords: PasswordService) {}

  @Post(':id/reset-password')
  @Roles(UserRole.ADMIN)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  reset(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ChangePasswordDto,
  ) {
    return this.passwords.change(actor, input, id.toLowerCase());
  }
}
