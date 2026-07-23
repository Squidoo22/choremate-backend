# ChoreMate / Together — Backend

Node.js + Express + Prisma + PostgreSQL API для платформи спільного управління побутовими обов'язками.

## Стек
- Node.js / Express
- PostgreSQL
- Prisma ORM
- JWT-автентифікація
- node-cron (фонові задачі: прострочення)

## Швидкий старт

1. Встановити залежності:
   ```bash
   npm install
   ```

2. Підняти PostgreSQL локально через Docker:
   ```bash
   docker compose up -d
   ```

3. Скопіювати `.env.example` у `.env` і за потреби відредагувати:
   ```bash
   cp .env.example .env
   ```

4. Застосувати міграції Prisma (створить таблиці в БД):
   ```bash
   npm run prisma:migrate
   ```

5. Запустити сервер у dev-режимі:
   ```bash
   npm run dev
   ```

Сервер підніметься на `http://localhost:4000`. Перевірка: `GET /api/health`.

## Структура проєкту

```
prisma/
  schema.prisma        # моделі БД (User, Household, Task, AttentionRelay, ...)
src/
  config/db.js         # Prisma client singleton
  controllers/          # бізнес-логіка ендпоінтів
  routes/                # маршрути Express
  middleware/            # auth.middleware, error.middleware
  jobs/                  # фонові крон-задачі (overdue checker)
  utils/                 # jwt, invite code
  app.js                 # Express app
  server.js              # точка входу
```

## Реалізовані ендпоінти (MVP, згідно з BE user stories)

| Метод | Шлях | Опис |
|---|---|---|
| POST | /api/auth/register | Реєстрація користувача |
| POST | /api/auth/login | Логін |
| POST | /api/households | Створення спільного простору + invite-код |
| POST | /api/households/join | Приєднання за invite-кодом |
| GET  | /api/households/:id | Дані простору та учасників |
| POST | /api/tasks | Створення задачі |
| GET  | /api/households/:householdId/tasks | Список задач простору |
| PATCH | /api/tasks/:id/complete | Позначити виконаною (нараховує бали, стрік, створює наступний інстанс за регулярністю) |
| POST | /api/attention-relay | Зберегти компенсаційний жест за прострочену задачу |
| GET  | /api/households/:householdId/statistics | Статистика навантаження по учасниках |

Фонова крон-джоба кожні 15 хв переводить прострочені задачі (`PENDING` + `dueDate < now`) у статус `OVERDUE`.

## Що варто додати далі
- Prisma seed-скрипт для тестових даних
- Валідацію вхідних даних (наприклад, zod)
- Тести (jest + supertest)
- Google/Apple OAuth (наразі лише email/password)
- Push-сповіщення (nice to have з ТЗ)
