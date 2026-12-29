import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UsersModule } from '../users/users.module';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ApiKeyGuard } from '../../common/guards/api-key.guard';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { ttlSeconds } from './token.util';
import { PasswordController, AdminPasswordController } from './password.controller';
import { PasswordService } from './password.service';
import { PasswordEmailService } from './password-email.service';
import { SessionsModule } from './sessions.service';
import { GoogleIdentityService } from './google-identity.service';

@Module({
  imports: [
    UsersModule,
    SessionsModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('jwt.accessSecret'),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: ttlSeconds(config.getOrThrow<string>('jwt.accessTtl')),
        },
      }),
    }),
  ],
  controllers: [AuthController, PasswordController, AdminPasswordController],
  providers: [
    AuthService,
    GoogleIdentityService,
    PasswordService,
    PasswordEmailService,
    JwtStrategy,
    ApiKeyGuard,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [ApiKeyGuard, JwtModule, JwtStrategy],
})
export class AuthModule {}
