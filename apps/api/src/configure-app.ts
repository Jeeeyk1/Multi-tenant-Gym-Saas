import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import compression from 'compression';
import helmet from 'helmet';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { AppValidationPipe } from './common/pipes/app-validation.pipe';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { requestIdMiddleware } from './common/middleware/request-id.middleware';

/**
 * HTTP setup shared by main.ts and the integration tests, so tests run against the same
 * prefix, pipes, filters and middleware as production. Socket adapter and listen stay in main.ts.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const express = app.getHttpAdapter().getInstance();

  // Exact path matching: `/AUTH/login` or `/auth/login/` is not the same route as `/auth/login`.
  // Express reads these when it creates its router, i.e. on the first app.use() below, so they
  // must be set before any middleware is added.
  express.set('case sensitive routing', true);
  express.set('strict routing', true);

  // First middleware: assign a correlation id and open the AsyncLocalStorage scope
  // so every downstream handler, log line, and error carries it.
  app.use(requestIdMiddleware);

  // Security headers (HSTS, X-Content-Type-Options, etc.). Safe defaults for a JSON API.
  app.use(helmet());

  // gzip responses — trades a little CPU for much less bandwidth + faster mobile parse.
  app.use(compression());

  // Behind Caddy/Cloudflare in production — trust the first proxy so `req.ip`
  // (used by the auth throttle) is the real client IP, not the proxy's.
  express.set('trust proxy', 1);

  app.setGlobalPrefix(config.get<string>('app.apiPrefix') ?? 'api');

  app.useGlobalPipes(
    new AppValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());

  app.enableCors({ origin: config.get<string[]>('app.corsOrigins') ?? [], credentials: true });
}
