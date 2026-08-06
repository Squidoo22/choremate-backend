import { Logger, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

import { AppModule } from './app.module';
import { appConfig } from './config/app.config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);
  const logger = new Logger('Bootstrap');

  app.use(helmet());
  app.use(cookieParser());

  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
  });

  app.setGlobalPrefix(config.apiPrefix);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  // Closes DB connections and drains in-flight requests on SIGTERM.
  app.enableShutdownHooks();

  if (config.environment !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('ChoreMate API')
      .setDescription('API для спільного управління побутовими обов’язками')
      .setVersion('1.0')
      .addBearerAuth()
      .addTag('auth')
      .addTag('households')
      .addTag('health')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup(`${config.apiPrefix}/docs`, app, document);
    logger.log(`Swagger UI: http://localhost:${config.port}/${config.apiPrefix}/docs`);
  }

  await app.listen(config.port);
  logger.log(`ChoreMate API listening on http://localhost:${config.port}/${config.apiPrefix}/v1`);
}

void bootstrap();
