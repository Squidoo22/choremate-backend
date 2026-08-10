import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Story: a second member joins an existing shared space with an invite code.
 * Requires a running PostgreSQL (docker compose up -d) with migrations applied.
 */
describe('Join household (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const unique = Date.now();
  const password = 'Str0ngPass!';
  const ownerEmail = `e2e-join-${unique}-owner@example.com`;
  const joinerEmail = `e2e-join-${unique}-joiner@example.com`;

  let ownerToken: string;
  let joinerToken: string;
  let joinerId: string;
  let householdId: string;
  let inviteCode: string;

  const register = async (email: string) => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, name: 'E2E', password })
      .expect(201);

    return { token: response.body.accessToken as string, id: response.body.user.id as string };
  };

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

    ownerToken = (await register(ownerEmail)).token;
    const joiner = await register(joinerEmail);
    joinerToken = joiner.token;
    joinerId = joiner.id;

    const household = await request(app.getHttpServer())
      .post('/api/v1/households')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'E2E Спільний простір' })
      .expect(201);

    householdId = household.body.id;
    inviteCode = household.body.inviteCode;
  });

  afterAll(async () => {
    await prisma.household.deleteMany({ where: { id: householdId } });
    await prisma.user.deleteMany({ where: { email: { startsWith: `e2e-join-${unique}` } } });
    await app.close();
  });

  it('requires authentication', () =>
    request(app.getHttpServer()).post('/api/v1/households/join').send({ inviteCode }).expect(401));

  it('rejects a malformed code without touching the database', () =>
    request(app.getHttpServer())
      .post('/api/v1/households/join')
      .set('Authorization', `Bearer ${joinerToken}`)
      .send({ inviteCode: 'nope' })
      .expect(400));

  it('404s on a well-formed but non-existent code', () =>
    request(app.getHttpServer())
      .post('/api/v1/households/join')
      .set('Authorization', `Bearer ${joinerToken}`)
      .send({ inviteCode: 'ZZZZZZZZ' })
      .expect(404));

  it('adds the second user and persists the membership link', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/households/join')
      .set('Authorization', `Bearer ${joinerToken}`)
      .send({ inviteCode })
      .expect(200);

    expect(response.body.id).toBe(householdId);
    expect(response.body.members).toHaveLength(2);

    // The response is not proof of persistence — assert the row itself.
    const membership = await prisma.householdMember.findUnique({
      where: { userId_householdId: { userId: joinerId, householdId } },
    });

    expect(membership).not.toBeNull();
    expect(membership?.role).toBe('MEMBER');
  });

  it('lets the joined user read the space they now belong to', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/households/${householdId}`)
      .set('Authorization', `Bearer ${joinerToken}`)
      .expect(200);

    expect(response.body.members.map((m: { userId: string }) => m.userId)).toContain(joinerId);
  });

  it('409s when the same user joins twice', () =>
    request(app.getHttpServer())
      .post('/api/v1/households/join')
      .set('Authorization', `Bearer ${joinerToken}`)
      .send({ inviteCode })
      .expect(409));

  it('does not create a duplicate membership row after the repeated attempt', async () => {
    const count = await prisma.householdMember.count({
      where: { userId: joinerId, householdId },
    });

    expect(count).toBe(1);
  });

  it('accepts the snake_case invite_code field', async () => {
    const third = await register(`e2e-join-${unique}-third@example.com`);

    await request(app.getHttpServer())
      .post('/api/v1/households/join')
      .set('Authorization', `Bearer ${third.token}`)
      .send({ invite_code: inviteCode })
      .expect(200);

    const membership = await prisma.householdMember.findUnique({
      where: { userId_householdId: { userId: third.id, householdId } },
    });

    expect(membership).not.toBeNull();
  });

  it('accepts a pasted code with different case and separators', async () => {
    const fourth = await register(`e2e-join-${unique}-fourth@example.com`);
    const messyCode = `${inviteCode.slice(0, 4)}-${inviteCode.slice(4)}`.toLowerCase();

    await request(app.getHttpServer())
      .post('/api/v1/households/join')
      .set('Authorization', `Bearer ${fourth.token}`)
      .send({ inviteCode: messyCode })
      .expect(200);

    const membership = await prisma.householdMember.findUnique({
      where: { userId_householdId: { userId: fourth.id, householdId } },
    });

    expect(membership).not.toBeNull();
  });
});
