# ADR-0014: Deployment on Vercel

- **Status:** Proposed
- **Date:** 2026-11-24
- **Documentation mode:** Prospective
- **Decision owners:** Project owner, instructor

## Context
The instructor asked to deploy the project on Vercel. Vercel hosts static frontends and runs backends as functions; its documentation describes deploying Express applications. Functions are short-lived and stateless, so the design from earlier ADRs (a long-running server, a local database file, local image files, in-process timers) does not fit.

## Decision (proposed)
- **Frontend:** the Vite build, served as static files.
- **API:** the Express app exported by `createApp()` and wrapped by a thin entry file for Vercel. The same code can run on any Node host.
- **Database:** a hosted PostgreSQL, with a small connection pool (ADR-0006 amendment).
- **Images:** object storage behind a storage adapter (Vercel's blob storage or an S3-compatible service); nothing is written to the local disk.
- **Scheduled work:** protected internal endpoints for the jobs (close auctions, overdue settlements, retention), called by an external scheduler, plus lazy evaluation on reads (ADR-0010). The platform's own scheduler on the free plan is limited (the cron documentation I read allows roughly one run per day on the Hobby plan, with imprecise timing; a newer page mentions a 15-minute minimum), so it cannot be the only mechanism. Limits change; check the current documentation.
- **Same origin:** serve the API under `/api` from the same domain so session cookies are first-party and CORS is not needed in production.
- **Live updates:** polling, not long-lived connections.
- **Secrets:** platform environment variables only.

## Risks
- **Reachability from Iran:** community reports describe Vercel-hosted sites being unreachable from Iran and access errors; I found no official statement. **Test this before building more:** deploy the current frontend, open it from an Iranian network, and confirm that account creation and deployment work.
- Free-plan limits (execution time, data transfer, cron frequency) may not match the demo needs.
- Cold starts and connection counts need care (small pool, short queries).

## Alternatives considered
- Any Node host with a long-running process (a VPS or a container-less PaaS): simpler for in-process jobs and local files, but not what was requested. The portable design keeps this option open.

## Consequences
- Several earlier assumptions are replaced: no local image storage, no in-process scheduler, no SQLite in production.
- Deployment becomes its own task (F-032) with a smoke test and rollback plan.
