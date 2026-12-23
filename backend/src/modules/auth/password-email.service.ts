import { Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

@Injectable()
export class PasswordEmailService implements OnModuleDestroy {
  private readonly transport?: Transporter;
  private readonly from: string | undefined;
  private readonly origin: string;

  constructor(config: ConfigService) {
    this.origin = config.getOrThrow<string>('PUBLIC_APP_URL');
    this.from = config.get<string>('SMTP_FROM');
    const host = config.get<string>('SMTP_HOST');
    if (host && this.from) {
      const port = config.getOrThrow<number>('SMTP_PORT');
      this.transport = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: port !== 465,
        auth: {
          user: config.getOrThrow<string>('SMTP_USER'),
          pass: config.getOrThrow<string>('SMTP_PASSWORD'),
        },
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 10000,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
    }
  }

  assertConfigured(): void {
    if (!this.transport)
      throw new ServiceUnavailableException({
        code: 'PASSWORD_EMAIL_UNAVAILABLE',
        message: 'Email khôi phục chưa được cấu hình. Vui lòng liên hệ quản trị viên.',
      });
  }

  async sendReset(email: string, token: string): Promise<void> {
    this.assertConfigured();
    const link = new URL('/reset-password', this.origin);
    link.hash = `token=${token}`;
    await this.transport!.sendMail({
      from: this.from,
      to: email,
      subject: 'SafeOps — Khôi phục mật khẩu',
      text: `Bạn đã yêu cầu đặt lại mật khẩu SafeOps. Liên kết dùng một lần, có hiệu lực 15 phút:\n${link.href}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này. Không chia sẻ liên kết này.`,
    });
  }

  onModuleDestroy() {
    this.transport?.close();
  }
}
