# Implementation Plan — F-011 Backend foundation

- Status: In Progress
- Documentation mode: Prospective
- Related SPEC: `SPEC.md`
- Related ADRs: ADR-0005, ADR-0006, ADR-0008, ADR-0014

## 1. Implementation approach

Create `server/` as an independent npm package (ES modules, TypeScript strict, NodeNext resolution so relative imports end in `.js`). Keep `createApp` separate from the code that opens a port. Every item below is written test-first and committed as a failing test before the implementation.

Layout:

```
server/
  package.json  tsconfig.json  tsconfig.build.json  vitest.config.ts
  .env.example  .gitignore
  src/
    server.ts              opens the port, handles shutdown
    app.ts                 createApp(deps)
    config.ts              environment schema
    errors.ts              AppError, sendError
    logger.ts              structured logger
    middleware/            requestId, requestLogger, notFound, errorHandler
    modules/health/        health router
    db/                    connection.ts, migrator.ts, migrate-cli.ts, migrations/index.ts
```

## 2. Ordered tasks

1. **Package setup** (no tests): `package.json`, TypeScript configs, Vitest config, scripts, `.gitignore`, `.env.example`; install dependencies (express, zod, kysely, pg, helmet, cors, dotenv) and development packages (typescript, tsx, vitest, supertest, `@types/*`).
2. **Configuration.** Red: `config.test.ts`. Green: `config.ts`.
3. **Error envelope, request ID, 404, JSON errors, 500.** Red: `app.test.ts` and `errorHandler.test.ts`. Green: `errors.ts`, `middleware/*`, `logger.ts`.
4. **Health.** Red: health tests with a fake database check. Green: `modules/health`.
5. **Security headers and CORS.** Red: header and origin tests. Green: `helmet` and `cors` in `app.ts`.
6. **Entry point and scripts.** `server.ts`, `npm run dev`, `npm run build`, `npm start`; manual run of the health URL against a real database (after task 8).
7. **Database module.** `db/connection.ts` (pool, ping).
8. **Migrations.** Red: `db/migrator.test.ts` (PostgreSQL, skipped without `TEST_DATABASE_URL`). Green: `db/migrator.ts`, `db/migrate-cli.ts`, `db/migrations/index.ts`.
9. **PostgreSQL setup.** Install locally as a service, create the `ojbaha` and `ojbaha_test` databases, fill `.env`, run `npm run migrate` twice, run `npm run test:pg`.
10. **Documentation.** Server section in the root `README.md`, Task-List (F-011 → Done), ARCHITECTURE if the layout changed.

Tasks 2–5 and 7–8 can be done before PostgreSQL is installed; only the PostgreSQL tests and the real health check need it.

## 3. Database and migration plan

No business tables. The migration mechanism is validated with a temporary migration on a throwaway schema. The first real migration arrives with F-012.

## 4. API and frontend plan

Only `GET /api/v1/health`. The frontend is untouched. For local development the client (`localhost:5173`) will call the API (`localhost:3000`) cross-origin until F-032 introduces a same-origin proxy.

## 5. Test plan

Unit: configuration, error handler. HTTP (Supertest): envelope, request ID, JSON errors, health, headers, CORS. Database: migrations on PostgreSQL. Manual: run the real server and open the health URL.

## 6. Observability and operations

Structured JSON logs (one line per event) with the request ID; the health endpoint is the operational probe. A database-check timeout is not implemented yet (risk below).

## 7. Risks and mitigations

| Risk                                                         | Mitigation                                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| PostgreSQL installation takes time or fails                  | Tasks 2–5 do not need it; ask for help with the exact error             |
| The migration library's import path differs between versions | Check the installed version; the import is isolated in `db/migrator.ts` |
| A slow database blocks the health endpoint                   | Add a timeout in a follow-up if it shows up in practice                 |
| Over-building the foundation                                 | The scope list in SPEC §4 is the limit                                  |
| Relative imports need `.js` in NodeNext                      | Documented; the type checker reports each missing extension             |

## 8. Rollout and rollback

Branch `feature/backend-foundation`, Pull Request to `dev`. The package is isolated; rollback is a revert.

## 9. Completion checklist

- [ ] Acceptance criteria pass.
- [ ] Failing tests committed before implementations.
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass in `server/`.
- [ ] PostgreSQL tests pass (not skipped) at least once on the developer machine.
- [ ] Docs and Task-List updated.

## 10. Deviations

The first tests and implementations of tasks 2–5 were created in client/src by mistake and moved to server/src before being committed, so the red state of these tests is not visible in the Git history.

The database files of task 8 were first created in server/db by mistake and moved to server/src/db before being committed, so the red state of the migration tests is not visible in the Git history.
