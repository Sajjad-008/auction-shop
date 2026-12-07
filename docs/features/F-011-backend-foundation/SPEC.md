# Feature Specification — F-011 Backend foundation

- Status: Approved (2026-11-29)
- Documentation mode: Prospective
- Owner: Project owner
- Related backlog item: F-011
- Related ADRs: ADR-0005 (modular monolith), ADR-0006 (stack, PostgreSQL only), ADR-0008 (money and time), ADR-0014 (deployment constraints)

## 1. Problem and objective
There is no server. Every later backend feature needs the same base: a running API skeleton, validated configuration, a uniform error format, request tracing, a health endpoint, PostgreSQL access, and a migration mechanism. This feature builds that base and nothing else. The application must be created by a factory function so that tests (and later a serverless host) can use it without opening a port.

## 2. Actors and permissions
Developers and AI agents. Operators (health endpoint). No end-user feature is added.

## 3. User journeys
**Developer:** clones the repository → installs PostgreSQL once → copies `.env.example` to `.env` → runs the migrations → starts the API → opens `/api/v1/health` and sees "ok" → runs the tests.
**Failure paths:** a required variable is missing or invalid (the process stops with a clear message); the database is unreachable (health reports it); an unknown URL is requested (JSON 404).

## 4. Scope
### In scope
- A `server/` package (TypeScript strict, ES modules) next to `client/`.
- `createApp(deps)` factory and a separate `server.ts` entry point with graceful shutdown.
- Configuration from environment variables, validated with a schema.
- Request ID, request logging, error envelope, JSON 404, invalid-JSON and oversized-body handling.
- Security headers and CORS for exactly one configured origin.
- `GET /api/v1/health` with a database check.
- PostgreSQL connection through Kysely (the only module that touches the driver).
- Migration runner (`migrate`, `migrate:down`) with an in-code migration registry.
- Tests: unit and HTTP tests without a database; PostgreSQL migration tests that run when `TEST_DATABASE_URL` is set.
- `.env.example`, `.gitignore`, and server instructions in the root `README.md`.
### Out of scope
- Authentication, business tables, and business endpoints (F-012 onward).
- CI pipeline (F-022), Docker, Redis, Vercel entry file (F-032).
- Image uploads (F-015).

## 5. Functional requirements
- **FR-BE-001** `npm run dev` shall start the API with automatic reload on the configured port; `npm start` shall run the compiled output.
- **FR-BE-002** Configuration shall be read from the environment and validated at startup. An invalid or missing required value shall stop the process with a message that names the variable and never prints values.
- **FR-BE-003** `GET /api/v1/health` shall return `200 { "status": "ok", "db": "up", "time": <UTC ISO> }` when the database answers and `503 { "status": "degraded", "db": "down", "time": … }` otherwise (including when the check throws). It shall not expose versions, paths, or stack traces.
- **FR-BE-004** Every response shall include `X-Request-Id`. A valid incoming `X-Request-Id` (8–64 characters of letters, digits, `.`, `_`, `-`) shall be reused; otherwise a new one shall be generated. Error bodies shall include `requestId`.
- **FR-BE-005** Unknown routes shall return `404 { "code": "NOT_FOUND", … }`. Unhandled errors shall return `500 { "code": "INTERNAL_ERROR", … }` without a stack trace or the original message.
- **FR-BE-006** A request body that is not valid JSON shall return `400 { "code": "INVALID_JSON", … }`; a body over 100 KB shall return `413 { "code": "PAYLOAD_TOO_LARGE", … }`.
- **FR-BE-007** CORS shall allow only `CLIENT_ORIGIN`, with credentials. Requests from other origins shall receive no CORS allow headers.
- **FR-BE-008** Only one module shall create the database connection from `DATABASE_URL`. No other module shall import a database driver.
- **FR-BE-009** `npm run migrate` shall apply pending migrations and be safe to run twice; `npm run migrate:down` shall roll back the latest migration (development only).
- **FR-BE-010** `npm test` shall run all tests; PostgreSQL tests shall run when `TEST_DATABASE_URL` is set and shall be skipped with a visible warning otherwise. `npm run test:pg` shall run only the database tests.
- **FR-BE-011** `.env.example` shall document every variable; `.env` shall be ignored by Git.
- **FR-BE-012** Messages shown to users shall be Persian and formal; error `code` values are stable English identifiers.
- **FR-BE-013** Standard security headers shall be set on every response.

## 6. Business rules and invariants
- Time is UTC ISO 8601; the server clock is authoritative (ADR-0008).
- Secrets never appear in logs, responses, or Git.

## 7. UX/API behavior
Only operational endpoints. Error envelope: `{ "code": string, "message": string, "requestId": string }`.

## 8. Data impact
No business tables. The migration mechanism creates its own bookkeeping tables.

## 9. Security and privacy
Security headers; one allowed CORS origin; no stack traces or internal messages in responses; request bodies are size-limited; logs are structured and contain no secrets or personal data.

## 10. Edge cases
Port already in use; `PORT` not a number; `CLIENT_ORIGIN` not a URL; PostgreSQL unreachable at startup (the process still starts and health reports `down`); two concurrent `migrate` runs (the migration library locks); oversized body; invalid `X-Request-Id`; request from an origin that differs only by port.

## 11. Acceptance criteria
1. **Given** a clean clone and a local PostgreSQL, **when** the developer follows the README, **then** the API starts and `/api/v1/health` returns `200` with `"db": "up"`.
2. **Given** `PORT=abc`, **when** the process starts, **then** it exits with a message naming `PORT` and not printing the value.
3. **Given** an unknown path, **then** the response is `404` with code `NOT_FOUND` and a `requestId`.
4. **Given** a valid `X-Request-Id`, **then** the same ID is returned in the header; **given** an invalid one, **then** a new ID is returned.
5. **Given** malformed JSON, **then** the response is `400 INVALID_JSON`; **given** an oversized body, `413 PAYLOAD_TOO_LARGE`.
6. **Given** a request from another origin, **then** the response has no `access-control-allow-origin`; **given** the allowed origin, **then** it has that origin and `access-control-allow-credentials: true`.
7. **Given** the database check fails or throws, **then** health returns `503` with `"db": "down"`.
8. **Given** a handler that throws, **then** the response is `500 INTERNAL_ERROR` and does not contain the thrown message.
9. **Given** `npm run migrate` twice, **then** the second run applies nothing and exits successfully.
10. **Given** `TEST_DATABASE_URL` is unset, **when** the tests run, **then** the PostgreSQL tests are skipped with a warning.

## 12. Test strategy
TDD with Vitest and Supertest against `createApp()` (no network port, a fake database check). Configuration and error-handler tests are pure unit tests. Migration tests run on a throwaway PostgreSQL schema that is dropped afterwards.

## 13. Dependencies and open questions
Requires ADR-0006 (accepted). Requires a local PostgreSQL (task 9 of the plan). Open: none.

## 14. Definition of Ready
- [x] Task-List entry
- [x] SPEC and PLAN
- [x] ADR-0006 accepted (PostgreSQL only)
- [x] Testable acceptance criteria
