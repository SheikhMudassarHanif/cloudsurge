import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { AuditService, DB } from './core/audit.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AuthGuard } from './auth/auth.guard';
import { openDb } from './core/database';
import { CommentsService } from './comments/comments.service';
import { ImportsController } from './imports/imports.controller';
import { ImportsService } from './imports/imports.service';
import { ResultsController } from './results/results.controller';
import { ResultsService } from './results/results.service';
import { LabsController } from './labs/labs.controller';
import { LabsService } from './labs/labs.service';
import { ReviewService } from './imports/review.service';
import { seed } from './core/seed';

export async function createApp(dbPath: string) {
  const db = openDb(dbPath);
  seed(db);

  @Module({
    controllers: [AuthController, ImportsController, ResultsController, LabsController],
    providers: [
      { provide: DB, useValue: db }, AuditService, AuthService, ImportsService, ResultsService, LabsService, ReviewService, CommentsService,
      { provide: APP_GUARD, useClass: AuthGuard },
    ],
  })
  class AppModule {}

  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  app.use((_req: any, res: any, next: () => void) => {
    res.setHeader('Cache-Control', 'no-store'); // patient data must not sit in browser caches
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });
  return { app, db };
}
