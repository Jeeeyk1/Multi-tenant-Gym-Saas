import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import compression from 'compression';
import helmet from 'helmet';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { requestIdMiddleware } from './common/middleware/request-id.middleware';

/**
 * HTTP setup shared by main.ts and the integration tests, so tests run against the same
 * prefix, pipes, filters and middleware as production. Socket adapter and listen stay in main.ts.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);

  // First middleware: assign a correlation id and open the AsyncLocalStorage scope
  // so every downstream handler, log line, and error carries it.
  app.use(requestIdMiddleware);

  // Security headers (HSTS, X-Content-Type-Options, etc.). Safe defaults for a JSON API.
  app.use(helmet());

  // gzip responses — trades a little CPU for much less bandwidth + faster mobile parse.
  app.use(compression());

  // Behind Caddy/Cloudflare in production — trust the first proxy so `req.ip`
  // (used by the auth throttle) is the real client IP, not the proxy's.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  app.setGlobalPrefix(config.get<string>('app.apiPrefix') ?? 'api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());

  app.enableCors({ origin: config.get<string[]>('app.corsOrigins') ?? [], credentials: true });
}
