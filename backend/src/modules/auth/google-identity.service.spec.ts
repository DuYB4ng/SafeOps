import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { GoogleIdentityService } from './google-identity.service';

describe('Google identity verification', () => {
  const input = { credential: 'google-token', nonce: 'a'.repeat(64) };
  const payload = {
    sub: 'google-user',
    email: 'reporter@gmail.com',
    email_verified: true,
    name: 'Reporter',
    nonce: input.nonce,
  };
  const verify = jest.spyOn(OAuth2Client.prototype, 'verifyIdToken');
  const service = new GoogleIdentityService(new ConfigService({ GOOGLE_CLIENT_ID: 'web-client' }));

  afterEach(() => verify.mockReset());

  function token(claims: Record<string, unknown>) {
    verify.mockResolvedValue({ getPayload: () => claims } as never);
  }

  it('verifies against the configured audience and returns only identity fields', async () => {
    token(payload);
    await expect(service.verify(input)).resolves.toEqual({
      subject: payload.sub,
      email: payload.email,
      fullName: payload.name,
      authoritativeEmail: true,
    });
    expect(verify).toHaveBeenCalledWith({ idToken: input.credential, audience: 'web-client' });
  });

  it.each([
    { ...payload, nonce: 'another-browser' },
    { ...payload, email_verified: false },
    { ...payload, sub: '' },
    { ...payload, email: 'invalid' },
  ])('rejects an invalid claim without exposing credentials', async (claims) => {
    token(claims);
    await expect(service.verify(input)).rejects.toThrow('Invalid Google identity');
  });

  it('rejects signature/audience/expiry failures returned by the official library', async () => {
    verify.mockImplementation(() => {
      throw new Error('private-google-token');
    });
    await expect(service.verify(input)).rejects.toThrow('Invalid Google identity');
  });

  it('fails closed when Google login is not configured', async () => {
    const unavailable = new GoogleIdentityService(new ConfigService());
    await expect(unavailable.verify(input)).rejects.toThrow('Google sign-in is not configured');
    expect(verify).not.toHaveBeenCalled();
  });

  it('does not treat third-party email as authoritative for automatic signup', async () => {
    token({ ...payload, email: 'reporter@example.com' });
    await expect(service.verify(input)).resolves.toMatchObject({ authoritativeEmail: false });
    token({ ...payload, email: 'reporter@company.com', hd: 'company.com' });
    await expect(service.verify(input)).resolves.toMatchObject({ authoritativeEmail: true });
  });
});
