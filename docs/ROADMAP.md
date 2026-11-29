# Delivery Roadmap (v2, 2026-11-24)

The term ends at the end of Dey 1405 (about 2027-01-20), roughly **eight weeks** from now. The scope grew after instructor feedback (moderation, settlement with penalties, dynamic category tree, deployment), so work is ranked. The ranking is a recommendation to be agreed with the instructor.

## Priorities (MoSCoW)

**Must** — the core flow end to end on a public URL
F-011 foundation · F-012 identity · F-013 catalog · F-014 bidding core · F-015 seller auctions · F-029 settlement with simulated payment · F-030 default, penalty, re-open (basic) · F-020 frontend integration · F-032 deployment

**Should**
F-028 moderation (rule-based + review queue) · F-026/F-027 category tree and dynamic categories · F-025 landing showcase · F-017 notifications and scheduled events · F-019 administrator panel (minimal: moderation queue and categories)

**Could**
F-016 favorites and "My bids" on the server · F-018 support tickets on the server · F-031 retention (hide only) · real AI-model adapter · real payment gateway · F-021 live updates

**Won't (this term)**
Wallet/deposit and monetary fines · auto-extension · image moderation by AI · e-mail/SMS · carrier integration

## Timeline (proposal)

| Week | Dates (approx.) | Work | Exit gate |
|---:|---|---|---|
| 1 | Nov 24 – Nov 30 | Decisions; Vercel reachability test; install PostgreSQL; **F-025 and F-026 (frontend, TDD)** | Showcase and category tree merged; decisions recorded in the SRS and ADRs |
| 2 | Dec 1 – Dec 7 | **F-011** foundation | Health endpoint, migrations, tests on PostgreSQL |
| 3 | Dec 8 – Dec 14 | **F-012** identity and roles | Role tests; admin only by seed |
| 4 | Dec 15 – Dec 21 | **F-013** catalog + **F-014** bidding core (start) | Catalog served from the database |
| 5 | Dec 22 – Dec 28 | **F-014** finish, concurrency proof; **F-015** seller auctions with image adapter | N parallel bids give one success |
| 6 | Dec 29 – Jan 4 | **F-028** moderation; **F-029** settlement and payment adapter | Winner can pay (simulated); seller unlocked |
| 7 | Jan 5 – Jan 11 | **F-030** default and re-open; **F-017** events; **F-020** integration (start) | Overdue settlement re-opens an auction once |
| 8 | Jan 12 – Jan 20 | **F-020** finish; **F-032** deployment; F-027/F-019 minimal; hardening, docs, demo | Public URL works; demo script rehearsed |

This is tight. If a week slips, cut in this order: F-027 dynamic categories (keep the static tree), F-019 beyond the moderation queue, F-031, F-018, F-016 server-side.

## Phases and exit gates

**Phase 0 — Decisions and frontend-only features (week 1)** F-025, F-026; ADR decisions.

**Phase 1 — Backend foundation (week 2)** F-011. Gate: a clean clone runs the API, migrations, and tests with documented commands.

**Phase 2 — Identity (week 3)** F-012. Gate: a buyer cannot reach seller routes; administrators cannot be created through the API.

**Phase 3 — Catalog and bidding (weeks 4–5)** F-013, F-014, F-015. Gate: concurrent bids produce exactly one success; deleting an auction with bids is rejected.

**Phase 4 — Trust and settlement (weeks 6–7)** F-028, F-029, F-030, F-017. Gate: uncertain content waits for an administrator; an overdue settlement re-opens an auction exactly once; running a job twice changes nothing.

**Phase 5 — Integration and release (week 8)** F-020, F-032, minimal F-019/F-027. Release gate: all Must tasks Done, no known critical security or data-integrity defect, deployment smoke test passes, open decisions in `docs/SRS.md` §13 resolved or accepted as defaults.

## Risks to watch
| Risk | Response |
|---|---|
| Vercel is unreachable from Iran or blocks the account | Test in week 1; keep the code portable; choose a fallback host early |
| Scope too large for eight weeks | Follow the cut order above |
| Penalty and payment rules are unclear | Defaults in SRS §13; confirm with the instructor |
| "Simple AI" interpreted as a real model | Rule-based layer plus adapter (ADR-0012); confirm acceptance |
| Frontend/backend drift | Shared types and contract tests (F-020) |
