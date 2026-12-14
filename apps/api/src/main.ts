import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module.js';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter.js';
import { CorrelationIdInterceptor } from './common/interceptors/correlation-id.interceptor.js';

async function bootstrap(): Promise<void> {
  const logger = new Logger('NIGHTBITE-API');
  const app = await NestFactory.create(AppModule, {
    rawBody: true, // Required for HMAC-SHA256 payment webhook verification
  });

  const expressApp = app.getHttpAdapter().getInstance() as {
    set?: (setting: string, val: unknown) => void;
    use?: (fn: (req: Request, res: Response, next: NextFunction) => void) => void;
  };
  expressApp.set?.('etag', false);
  expressApp.use?.((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Vary', 'Origin');
    next();
  });

  app.setGlobalPrefix('api/v1');

  app.useSecurityHeaders({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    strictTransportSecurity: { maxAge: 31536000, includeSubDomains: true, preload: true },
  });

  const webOrigin = process.env.WEB_BASE_URL ?? 'http://localhost:3000';
  const adminOrigin = process.env.ADMIN_BASE_URL ?? 'http://localhost:3005';
  const riderOrigin = process.env.RIDER_BASE_URL ?? 'http://localhost:3002';
  const extraOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.enableCors({
    origin: [webOrigin, adminOrigin, riderOrigin, ...extraOrigins],
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-Id', 'Idempotency-Key'],
  });

  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new CorrelationIdInterceptor());
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  logger.log(`NIGHTBITE API listening on port ${port} (/api/v1)`);
}

bootstrap().catch((err) => {
  console.error('Fatal bootstrap error', err);
  process.exit(1);
});
