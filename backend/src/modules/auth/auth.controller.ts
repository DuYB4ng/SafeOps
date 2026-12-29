import { Body, Controller, Get, Header, HttpCode, Patch, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiBadRequestResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { LogoutDto } from './dto/logout.dto';
import { AuthenticatedUser } from './types/authenticated-user';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { GoogleIdentityService } from './google-identity.service';

@ApiTags('auth')
@ApiBadRequestResponse({ description: 'VALIDATION_FAILED' })
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly google: GoogleIdentityService,
  ) {}

  @Public()
  @Post('google')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'Same session response as login; new accounts are REPORTER only' })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED' })
  @ApiConflictResponse({ description: 'GOOGLE_ACCOUNT_NOT_LINKED' })
  async googleLogin(@Body() body: GoogleLoginDto) {
    return this.auth.loginGoogle(await this.google.verify(body));
  }

  @Public()
  @Post('register')
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ description: 'Safe REPORTER profile; no tokens or passwordHash' })
  @ApiConflictResponse({ description: 'EMAIL_ALREADY_EXISTS' })
  register(@Body() body: RegisterDto) {
    return this.auth.register(body);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'data: accessToken, refreshToken, expiresIn (seconds), user' })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED' })
  login(@Body() body: LoginDto) {
    return this.auth.login(body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'data: accessToken, refreshToken, expiresIn (seconds)' })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED' })
  refresh(@Body() body: RefreshTokenDto) {
    return this.auth.refresh(body.refreshToken);
  }

  @ApiBearerAuth()
  @Post('logout')
  @ApiForbiddenResponse({ description: 'FORBIDDEN_SCOPE: token belongs to another user' })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'data: { loggedOut: true }' })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED' })
  logout(@CurrentUser() user: AuthenticatedUser, @Body() body: LogoutDto) {
    return this.auth.logout(user.id, body.refreshToken);
  }

  @ApiBearerAuth()
  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'Current safe own profile, including unitId (null or UUID)' })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }

  @ApiBearerAuth()
  @Patch('me')
  @Roles(UserRole.REPORTER)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'Updated safe own profile; fullName and phone only' })
  @ApiForbiddenResponse({ description: 'FORBIDDEN_ROLE' })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED' })
  updateMe(@CurrentUser() user: AuthenticatedUser, @Body() body: UpdateProfileDto) {
    return this.auth.updateProfile(user.id, body);
  }
}
