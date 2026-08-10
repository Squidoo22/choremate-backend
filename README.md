# ChoreMate — Backend

NestJS + Prisma + PostgreSQL API для платформи спільного управління побутовими обов'язками.

## Стек

- **NestJS 11** (TypeScript, strict mode)
- **PostgreSQL 16** + **Prisma ORM 6**
- **Passport JWT** — access-токени + ротаційні refresh-токени
- **argon2id** — хешування паролів
- **Google Sign-In** — два потоки: серверний redirect і перевірка ID-токена
- **Swagger** — автодокументація API
- **Jest + Supertest** — unit- та e2e-тести

## Швидкий старт

1. Встановити залежності:

   ```bash
   npm install
   ```

2. Підняти PostgreSQL:

   ```bash
   docker compose up -d
   ```

   > Якщо порт 5432 уже зайнятий локальним PostgreSQL, підніміть контейнер на іншому порту:
   > `POSTGRES_PORT=5433 docker compose up -d` і вкажіть цей порт у `DATABASE_URL`.

3. Створити `.env` і згенерувати секрет (мінімум 32 символи, інакше застосунок не стартує):

   ```bash
   cp .env.example .env
   ```

   ```bash
   openssl rand -base64 48
   ```

4. Застосувати міграції:

   ```bash
   npm run prisma:migrate
   ```

5. Запустити сервер:

   ```bash
   npm run start:dev
   ```

API: `http://localhost:4000/api/v1` · Swagger: `http://localhost:4000/api/docs` · Health: `GET /api/v1/health`

## Структура проєкту

```
prisma/
  schema.prisma            # моделі БД
  migrations/              # SQL-міграції
src/
  common/                  # наскрізні речі: фільтри, інтерсептори, декоратори
  config/                  # namespaced-конфіги + Joi-валідація env
  prisma/                  # PrismaService (глобальний модуль)
  auth/                    # реєстрація, вхід, токени, Google
    dto/ guards/ strategies/ interfaces/
  users/                   # репозиторій і сервіс користувачів
  households/              # спільні простори та коди запрошень
  health/                  # health-check із пінгом БД
  app.module.ts
  main.ts
test/                      # e2e-тести
```

Модулі організовані за фічами, доступ до БД інкапсульовано в репозиторіях
(`UsersRepository`, `HouseholdsRepository`), тож сервіси містять лише бізнес-логіку.

## Ендпоінти

Усі шляхи версіоновані: префікс `/api/v1`.

### Auth

| Метод | Шлях | Опис | Авторизація |
|---|---|---|---|
| POST | `/auth/register` | Реєстрація (email + пароль), повертає пару токенів | — |
| POST | `/auth/login` | Вхід за email і паролем | — |
| POST | `/auth/refresh` | Ротація пари токенів | refresh-токен |
| POST | `/auth/logout` | Анулювання переданого refresh-токена | — |
| POST | `/auth/logout-all` | Вихід на всіх пристроях | Bearer |
| GET | `/auth/me` | Поточний користувач | Bearer |
| POST | `/auth/google` | Вхід за Google ID-токеном (мобільний/SPA клієнт) | — |
| GET | `/auth/google` | Старт OAuth-редіректу на Google (веб) | — |
| GET | `/auth/google/callback` | Callback Google → редірект на клієнт | — |

### Households

| Метод | Шлях | Опис |
|---|---|---|
| POST | `/households` | Створити простір; творець стає `ADMIN`, повертається `inviteCode` + `inviteLink` |
| POST | `/households/join` | Приєднатися за кодом запрошення (`inviteCode` або `invite_code`) |
| GET | `/households` | Простори поточного користувача |
| GET | `/households/:id` | Дані простору та учасників (лише для учасників) |

Приклад відповіді `POST /api/v1/households`:

```json
{
  "id": "0f6e...",
  "name": "Наша квартира",
  "inviteCode": "K7M2QPXR",
  "inviteLink": "http://localhost:5173/join/K7M2QPXR",
  "members": [{ "userId": "8ab1...", "name": "Анна", "role": "ADMIN", "points": 0 }],
  "createdAt": "2026-01-01T10:00:00.000Z"
}
```

### Приєднання за кодом запрошення

`POST /api/v1/households/join` приймає код у полі `inviteCode` або `invite_code`.
Регістр, пробіли та дефіси нормалізуються, тож код, скопійований із чату
(`k7m2-qpxr`), спрацює. Невідомі символи **не** відкидаються — код із помилкою
отримає `400`, а не перетвориться на інший валідний код.

| Ситуація | Відповідь |
|---|---|
| Некоректний формат | `400` |
| Коду не існує | `404` |
| Користувач уже в просторі | `409` |
| Успіх | `200` + дані простору з оновленим списком учасників |

Подвійне натискання не створює дубль: перевірка членства доповнена обробкою
унікального індексу `(userId, householdId)`, тож паралельні запити теж дають `409`.
Ендпоінт має окремий ліміт (10 запитів/хв), оскільки це єдине місце, де код
запрошення можна підбирати.

## Автентифікація

- **Access-токен** — JWT, живе 15 хв, передається в `Authorization: Bearer <token>`.
  Payload мінімальний (`sub`, `email`) — жодних ролей чи чутливих даних.
- **Refresh-токен** — випадковий рядок на 384 біти. У БД зберігається лише його
  SHA-256-хеш. Кожне оновлення **ротує** токен: старий одразу анулюється.
  Повторне використання вже витраченого токена трактується як витік і анулює
  всі сесії користувача.
- Refresh-токен додатково ставиться як `httpOnly`-cookie `refresh_token`, тому
  веб-клієнт може не зберігати його в JS. Мобільний клієнт бере його з тіла відповіді.
- Усі маршрути закриті глобальним `JwtAuthGuard`; публічні позначаються `@Public()`.

### Google Sign-In

Google — **додатковий** спосіб входу поверх email + пароля. Підтримано обидва потоки:

1. **ID-токен** (`POST /auth/google`) — клієнт сам отримує ID-токен від Google
   і надсилає його; сервер перевіряє підпис, термін дії та `aud` через `google-auth-library`.
2. **Серверний redirect** (`GET /auth/google` → `/auth/google/callback`) — класичний
   веб-потік на `passport-google-oauth20`. Після успіху сервер редіректить на
   `GOOGLE_SUCCESS_REDIRECT_URL` з access-токеном у query, а refresh-токен віддає у cookie.

Якщо `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` не задані, ці маршрути повертають `503`,
а решта API працює як звичайно.

**Зв'язування акаунтів:** якщо email із Google збігається з наявним локальним акаунтом,
Google-ідентичність прив'язується до нього — але лише коли Google підтвердив email
(`email_verified`). Це закриває вектор захоплення акаунта через непідтверджену адресу.

## Безпека

- `argon2id` (19 MiB, 2 проходи) замість bcrypt — memory-hard, без обрізання на 72 байтах.
- При вході з невідомим email пароль усе одно хешується, щоб час відповіді не
  видавав, чи зареєстрована адреса.
- Глобальний `ValidationPipe` з `whitelist` + `forbidNonWhitelisted`.
- `helmet`, CORS за списком дозволених origin, rate limiting (`@nestjs/throttler`):
  окремі суворіші ліміти на `register`, `login` та Google-вхід.
- Сутність `User` ніколи не серіалізується напряму — лише через `UserResponseDto`.
- Централізований `AllExceptionsFilter` мапить помилки Prisma, тож назовні не
  витікають деталі БД.

## Тести

```bash
npm test
```

```bash
npm run test:e2e
```

E2E-тести потребують піднятої БД із застосованими міграціями та перевіряють
критерії прийняття: хешування пароля в БД, створення простору з роллю `ADMIN`,
унікальність `invite_code` і повернення посилання, а також ротацію refresh-токенів.

## Що далі

Наступні user stories: задачі (`/tasks`), естафета уваги, статистика,
крон прострочень, спільні цілі та винагороди — моделі для них уже є в
`schema.prisma`.
