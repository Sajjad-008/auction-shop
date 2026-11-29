# ADR-0010: Auction lifecycle, settlement, penalties, and re-opening

- **Status:** Proposed
- **Date:** 2026-11-24
- **Documentation mode:** Prospective
- **Decision owners:** Project owner, instructor (for the penalty rules)

## Context
Until now an auction only ended. The instructor asked for a post-auction flow: the winner gives an address and pays within a period, the seller ships only after payment, and a winner who does not comply is penalized and the auction runs again. Completed auctions are removed after a short period.

## Decision (proposed)
1. **Stored status** on every auction: `pending_review`, `rejected`, `running`, `ended_unsold`, `awaiting_payment`, `paid`, `shipped`, `completed`, `hidden`. Earlier documents said "ended is derived from `end_at`"; that still holds for the public view of a running auction, but settlement states must be stored.
2. **Time-driven transitions** (end → awaiting payment, overdue → penalty and re-open, retention → hidden) are idempotent functions of the server clock. They run lazily when an auction is read **and** from a periodic job. Correctness must not depend on how often the job runs (the hosting target limits scheduled runs, ADR-0014).
3. **Settlement record** per auction round: winner, amount, due time, address snapshot, payment status, shipping timestamps.
4. **Penalties** are stored per user (kind, auction, expiry). The first default gives a warning and a 7-day bidding suspension, the second 30 days, the third goes to administrator review. A monetary fine is deferred because it needs a wallet or deposit.
5. **Re-opening:** the defaulter's bids on that auction are marked `void` (never deleted), the round number increases, a new `end_at` is set (default 24 hours), the defaulter is barred from the auction, and the current price is the highest remaining valid bid (or the start price). Re-opening happens at most twice; then the auction closes unsold.
6. **Bid placement** (ADR-0007) additionally rejects suspended users and barred bidders and ignores void bids when computing the highest bid.

## Alternatives considered
- Offer the item to the second-highest bidder (second-chance offer): fairer to bidders but adds a second negotiation flow; can be added later.
- Derive every state from timestamps only: removes stored state but makes payment and shipping states awkward and hard to audit.

## Consequences
- The bid table gets a status (`active`/`void`); BR-006 now says users cannot edit or withdraw, while the system may void.
- Notifications are required for winner, seller, and previous bidders (F-017).
- The state machine is tested as a pure function with an injected clock before it is wired to the database.
- The deadline, round length, and penalty durations are settings, not constants.
