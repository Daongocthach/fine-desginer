import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { AppModule } from './app.module';
import { APP_OPTIONS } from './app.options';
import { AppLogger } from './common/logging/error-log.store';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { securityHeaders } from './common/security/security-headers';
import { setUploadHeaders } from './common/security/upload-cors';
import { RuntimeSiteService } from './modules/release-packages/runtime-site.service';
import { startRuntimePortListeners } from './modules/projects/runtime-port-listener';
import type * as http from 'node:http';
async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    ...APP_OPTIONS,
    logger: new AppLogger(),
  });
  // SIGTERM/SIGINT run the destroy hooks: PLC sessions are closed and poll
  // leases released instead of waiting for their TTL on every deploy.
  app.enableShutdownHooks();
  const config = app.get(ConfigService);
  const uploadDirectory = resolve(
    __dirname,
    '..',
    config.get<string>('UPLOAD_DIR', 'uploads'),
  );
  mkdirSync(uploadDirectory, { recursive: true });
  const trustProxy = config.get<number>('TRUST_PROXY', 0);
  if (trustProxy > 0) app.set('trust proxy', trustProxy);
  // Helmet must run before static assets so uploads get nosniff/CSP headers.
  app.use(securityHeaders());
  app.useStaticAssets(uploadDirectory, {
    prefix: '/uploads/',
    immutable: true,
    maxAge: '1y',
    setHeaders: setUploadHeaders,
  });
  // Runtime entry on dedicated project port
  app.use(app.get(RuntimeSiteService).portMiddleware());
  // Runtime entry and release/template static files (outside /api).
  app.use(app.get(RuntimeSiteService).router());
  app.setGlobalPrefix('api');
  const rawCors = config.get<string>('CORS_ORIGINS', 'http://localhost:5173');
  const allowedOrigins = rawCors
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const isOriginAllowed = (origin: string): boolean =>
    allowedOrigins.includes('*') || allowedOrigins.includes(origin);

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'Accept',
      'Origin',
      'X-Presence-Client-ID',
    ],
  });
  app.use(cookieParser());
  // Screen documents (up to 5000 nodes), agent jobs (draft + reference
  // images) and tag value reads (up to 100k tag IDs, ~4 MB) need more than
  // the 2 MB default; the limit is raised for those routes only. Documents
  // are size-checked again in DocumentsService.
  app.use(
    /^\/api\/(screens\/[0-9a-f-]{36}\/document|designer-agent\/screens\/[0-9a-f-]{36}\/jobs|projects\/[0-9a-f-]{36}\/tag-values)$/,
    json({ limit: '8mb' }),
  );
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  const swaggerConfig = new DocumentBuilder()
    .setTitle('FineDesign API')
    .setVersion('1.0')
    .setDescription('Backend API for FineDesign')
    .addBearerAuth()
    .build();
  // API docs describe every route; do not publish them in production.
  if (config.get<string>('NODE_ENV') !== 'production') {
    SwaggerModule.setup(
      'api/docs',
      app,
      SwaggerModule.createDocument(app, swaggerConfig),
    );
  }
  await app.listen(config.get<number>('PORT', 3000));
  const portListeners = startRuntimePortListeners(app, config);
  if (portListeners) {
    (app.getHttpServer() as http.Server).on('close', () => {
      void portListeners.close();
    });
  }
}
void bootstrap();
