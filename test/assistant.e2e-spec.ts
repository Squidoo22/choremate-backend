import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { AppModule } from '../src/app.module';

describe('Harmony Assistant API (e2e)', () => {
  let app: INestApplication;

  const unique = Date.now();
  const password = 'Str0ngPass!';
  const email = `e2e-assistant-${unique}@example.com`;

  let accessToken: string;

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();

    app.use(cookieParser());

    app.setGlobalPrefix('api');

    app.enableVersioning({
      type: VersioningType.URI,
      defaultVersion: '1',
    });

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();

    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        name: 'E2E Assistant',
        password,
      })
      .expect(201);

    accessToken = response.body.accessToken as string;
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects a request without messages', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/assistant/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({})
      .expect(400);
  });

  it('rejects an empty messages array', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/assistant/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        messages: [],
      })
      .expect(400);
  });

  it('rejects an invalid message role', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/assistant/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        messages: [
          {
            role: 'invalid',
            content: 'Hello',
          },
        ],
      })
      .expect(400);
  });

  it('rejects a message without content', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/assistant/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        messages: [
          {
            role: 'user',
          },
        ],
      })
      .expect(400);
  });

  it('rejects an unknown field because of forbidNonWhitelisted', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/assistant/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        messages: [
          {
            role: 'user',
            content: 'Hello',
          },
        ],
        unknownField: 'test',
      })
      .expect(400);
  });

  it('accepts the frontend Harmony Assistant request structure', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/assistant/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        messages: [
          {
            role: 'user',
            content: 'Як справедливо розподілити домашні обов’язки?',
          },
        ],
        lang: 'uk',
        context: {
          household: 'My Household',
          me: 'E2E Assistant',
          members: [
            {
              name: 'E2E Assistant',
              points: 100,
              streak: 5,
            },
            {
              name: 'Partner',
              points: 80,
              streak: 3,
            },
          ],
          tasks: {
            active: 4,
            overdue: 1,
            done: 8,
            assignedByName: {
              'E2E Assistant': 2,
              Partner: 2,
            },
            doneByName: {
              'E2E Assistant': 5,
              Partner: 3,
            },
          },
          debts: [
            {
              debtor: 'Partner',
              creditor: 'E2E Assistant',
              description: 'Cook dinner',
            },
          ],
        },
      });

    /*
     * The request reaches the AssistantController successfully.
     * Because ANTHROPIC_API_KEY is intentionally not configured,
     * AssistantService returns HTTP 503.
     */
    expect(response.status).toBe(503);
    expect(response.body.message).toBe(
      'Harmony Assistant is not configured',
    );
  });

  it('returns 503 when Anthropic API key is not configured', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/assistant/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        messages: [
          {
            role: 'user',
            content: 'Give me a fair chore split.',
          },
        ],
        lang: 'en',
      })
      .expect(503);
  });
});

