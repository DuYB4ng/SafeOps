import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { LoggerModule, type Params as PinoLoggerParams } from 'nestjs-pino';
import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import { resolveEnvFilePaths } from './config/env-file';
import { validate } from './config/env.validation';
import jwtConfig from './config/jwt.config';
import loggerConfig from './config/logger.config';
import throttlerConfig from './config/throttler.config';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { CorrelationIdMiddleware } from './common/middlewares/correlation-id.middleware';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { IncidentTypesModule } from './modules/incident-types/incident-types.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { AlertActionsModule } from './modules/alerts/alert-actions.module';
import { AlertQueueModule } from './modules/alerts/alert-queue.module';
import { AlertIntakeModule } from './modules/alerts/alert-intake.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { AlertsModule } from './modules/alerts/alerts.module';
import { IncidentsModule } from './modules/incidents/incidents.module';
import { IncidentWorkflowsModule } from './modules/incident-workflows/incident-workflows.module';
import { IncidentNotificationsModule } from './modules/notifications/incident-notifications.module';
import { UnitsModule } from './modules/units/units.module';
import { DispatchModule } from './modules/dispatch/dispatch.module';
import { SlaModule } from './modules/sla/sla.module';
import { StatisticsModule } from './modules/statistics/statistics.module';
import { RoutingModule } from './modules/routing/routing.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolveEnvFilePaths(),
      validate,
      load: [appConfig, databaseConfig, jwtConfig, loggerConfig, throttlerConfig],
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): PinoLoggerParams =>
        config.getOrThrow<PinoLoggerParams>('logger'),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            ttl: config.getOrThrow<number>('throttler.ttl'),
            limit: config.getOrThrow<number>('throttler.limit'),
          },
        ],
      }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): TypeOrmModuleOptions => ({
        ...config.getOrThrow<TypeOrmModuleOptions>('database'),
        retryAttempts: 3,
        retryDelay: 1000,
      }),
    }),
    HealthModule,
    AuthModule,
    IncidentTypesModule,
    RealtimeModule,
    AlertActionsModule,
    AlertQueueModule,
    AlertIntakeModule,
    UploadsModule,
    AlertsModule,
    IncidentsModule,
    IncidentWorkflowsModule,
    IncidentNotificationsModule,
    UnitsModule,
    DispatchModule,
    SlaModule,
    StatisticsModule,
    RoutingModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }
}
