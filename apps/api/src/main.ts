// Must stay the first import: error reporting starts before anything else loads.
import './instrument';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';
import { RedisIoAdapter } from './common/adapters/redis-io.adapter';
import { RequestContextLogger } from './common/logger/request-context.logger';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  // Custom logger: prefixes every line with the request id (from AsyncLocalStorage).
  app.useLogger(new RequestContextLogger());
  const logger = new Logger('Bootstrap');

  const config = app.get(ConfigService);
  const port = config.get<number>('app.port') ?? 9001;
  const prefix = config.get<string>('app.apiPrefix') ?? 'api';

  // WebSocket adapter backed by Redis — enables real-time chat across
  // multiple API instances. Must be set before app.listen().
  const redisAdapter = new RedisIoAdapter(app, config);
  await redisAdapter.connectToRedis();
  app.useWebSocketAdapter(redisAdapter);

  // Prefix, validation, exception filter, security middleware, CORS (shared with the integration tests).
  configureApp(app);

  // Drain in-flight requests and disconnect Prisma/Redis cleanly on SIGTERM/SIGINT
  // (deploys, restarts) instead of dropping connections.
  app.enableShutdownHooks();

  await app.listen(port, '0.0.0.0');
  logger.log(`API listening on http://0.0.0.0:${port}/${prefix}`);
  logger.log(`Health: http://localhost:${port}/${prefix}/health`);
  logger.log(`WebSocket chat: ws://localhost:${port}/chat`);
}

bootstrap();
