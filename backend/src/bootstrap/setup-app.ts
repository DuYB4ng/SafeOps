import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { SafeOpsIoAdapter } from '../modules/realtime/socket-io.adapter';
import {
  API_DEFAULT_VERSION,
  API_PREFIX,
  SWAGGER_DOCS_PATH,
} from '../shared/constants/app.constants';

export function setupApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const corsOrigins = config.getOrThrow<string[]>('app.corsOrigins');
  app.useWebSocketAdapter(new SafeOpsIoAdapter(app, corsOrigins));

  app.use(helmet());
  app.use(cookieParser());

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} is not allowed by CORS`), false);
    },
    credentials: true,
  });

  app.setGlobalPrefix(API_PREFIX);
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: API_DEFAULT_VERSION,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('SafeOps API')
    .setDescription('SafeOps core backend API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(SWAGGER_DOCS_PATH, app, SwaggerModule.createDocument(app, swaggerConfig));

  app.enableShutdownHooks();
}
