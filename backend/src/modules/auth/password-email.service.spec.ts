import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import { PasswordEmailService } from './password-email.service';

describe('Password email', () => {
  afterEach(() => jest.restoreAllMocks());
  it('fails honestly without SMTP, without returning a token', () => {
    const service = new PasswordEmailService(
      new ConfigService({ PUBLIC_APP_URL: 'http://localhost:3000' }),
    );
    expect(() => service.assertConfigured()).toThrow('Email khôi phục chưa được cấu hình');
  });
  it('uses authenticated STARTTLS, a trusted origin and a fragment-only reset link', async () => {
    const sendMail = jest.fn().mockResolvedValue({});
    const close = jest.fn();
    const create = jest
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail, close } as unknown as ReturnType<
        typeof nodemailer.createTransport
      >);
    const service = new PasswordEmailService(
      new ConfigService({
        PUBLIC_APP_URL: 'https://safeops.example',
        SMTP_HOST: 'smtp.example',
        SMTP_PORT: 587,
        SMTP_USER: 'smtp-user',
        SMTP_PASSWORD: 'smtp-secret',
        SMTP_FROM: 'security@example.test',
      }),
    );
    await service.sendReset('reporter@example.test', 'a'.repeat(64));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        requireTLS: true,
        secure: false,
        disableFileAccess: true,
        disableUrlAccess: true,
      }),
    );
    const [message] = sendMail.mock.calls[0] as [{ to: string; text: string }];
    expect(message.to).toBe('reporter@example.test');
    expect(message.text).toContain(
      `https://safeops.example/reset-password#token=${'a'.repeat(64)}`,
    );
    service.onModuleDestroy();
    expect(close).toHaveBeenCalled();
  });
});
