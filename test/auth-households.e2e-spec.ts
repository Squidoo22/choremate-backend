import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Covers the acceptance criteria of the registration + shared space story end to end.
 * Requires a running PostgreSQL (docker compose up -d) with migrations applied.
 */
describe('Auth + Households (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const unique = Date.now();
  const email = `e2e-${unique}@example.com`;
  const password = 'Str0ngPass!';
  const createdHouseholdIds: string[] = [];

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );

    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    // Households do not cascade from the user, so remove them by id first.
    await prisma.household.deleteMany({ where: { id: { in: createdHouseholdIds } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: `e2e-${unique}` } } });
    await app.close();
  });

  let accessToken: string;
  let refreshToken: string;
  let inviteCode: string;

  describe('POST /api/v1/auth/register', () => {
    it('creates the user with a hashed password and returns tokens', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, name: 'E2E Користувач', password })
        .expect(201);

      expect(response.body.user).toMatchObject({ email, name: 'E2E Користувач' });
      expect(response.body.user).not.toHaveProperty('passwordHash');
      expect(response.body.accessToken).toEqual(expect.any(String));

      const stored = await prisma.user.findUnique({ where: { email } });
      expect(stored?.passwordHash).toMatch(/^\$argon2id\$/);
      expect(stored?.passwordHash).not.toBe(password);

      accessToken = response.body.accessToken;
      refreshToken = response.body.refreshToken;
    });

    it('rejects a weak password', () =>
      request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: `e2e-${unique}-weak@example.com`, name: 'Тест', password: 'weak' })
        .expect(400));

    it('rejects a duplicate email', () =>
      request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, name: 'Дубль', password })
        .expect(409));
  });

  describe('POST /api/v1/households', () => {
    it('requires authentication', () =>
      request(app.getHttpServer())
        .post('/api/v1/households')
        .send({ name: 'Без токена' })
        .expect(401));

    it('creates the space, makes the creator ADMIN, and returns invite code + link', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/households')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'E2E Квартира' })
        .expect(201);

      expect(response.body.inviteCode).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
      expect(response.body.inviteLink).toContain(`/join/${response.body.inviteCode}`);
      expect(response.body.members).toHaveLength(1);
      expect(response.body.members[0].role).toBe('ADMIN');

      inviteCode = response.body.inviteCode;
      createdHouseholdIds.push(response.body.id);
    });

    it('issues a different invite code for each space', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/households')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'E2E Дача' })
        .expect(201);

      expect(response.body.inviteCode).not.toBe(inviteCode);
      createdHouseholdIds.push(response.body.id);
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('rotates the refresh token and rejects the old one', async () => {
      const rotated = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken })
        .expect(200);

      expect(rotated.body.refreshToken).not.toBe(refreshToken);

      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken })
        .expect(401);
    });
  });
});
