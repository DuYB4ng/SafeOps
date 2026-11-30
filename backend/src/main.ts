import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { setupApp } from './bootstrap/setup-app';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);

  setupApp(app);

  const port = app.get(ConfigService).getOrThrow<number>('app.port');
  await app.listen(port, '0.0.0.0');
  logger.log(`Nest application listening on port ${port}`, 'Bootstrap');
}

void bootstrap().catch((error: unknown) => {
  console.error('Backend startup failed.', error);
  process.exitCode = 1;
});
