import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { isEmail } from 'class-validator';
import { GoogleLoginDto } from './dto/google-login.dto';

@Injectable()
export class GoogleIdentityService {
  private readonly client = new OAuth2Client();

  constructor(private readonly config: ConfigService) {}

  async verify(input: GoogleLoginDto) {
    const audience = this.config.get<string>('GOOGLE_CLIENT_ID');
    if (!audience)
      throw new ServiceUnavailableException({
        code: 'GOOGLE_AUTH_NOT_CONFIGURED',
        message: 'Google sign-in is not configured',
      });
    try {
      const ticket = await this.client.verifyIdToken({ idToken: input.credential, audience });
      const payload = ticket.getPayload();
      if (
        !payload?.sub ||
        payload.sub.length > 255 ||
        !payload.email ||
        payload.email.length > 255 ||
        !isEmail(payload.email) ||
        payload.email_verified !== true ||
        (payload as { nonce?: string }).nonce !== input.nonce
      )
        throw new Error('Invalid identity');
      return {
        subject: payload.sub,
        email: payload.email.trim().toLowerCase(),
        fullName: (payload.name?.trim() || payload.email.split('@')[0]).slice(0, 255),
        authoritativeEmail:
          payload.email.toLowerCase().endsWith('@gmail.com') || Boolean(payload.hd),
      };
    } catch {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Invalid Google identity' });
    }
  }
}
