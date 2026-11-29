# ADR-0012: Content moderation pipeline

- **Status:** Proposed
- **Date:** 2026-11-24
- **Documentation mode:** Prospective
- **Decision owners:** Project owner, instructor

## Context
Sellers publish free text and images. The instructor asked for a simple AI check that rejects prohibited items (for example weapons or inappropriate content) and approves clean auctions, with an administrator panel for the rest.

## Decision (proposed)
- New auctions are stored as `pending_review` and are not public.
- A `ContentModerator` interface returns `{ outcome: approved | rejected | needs_review, reason, matches }`.
- **Layer 1 (rule-based):** administrator-managed prohibited-items lists (Persian and English terms, normalized like the search) produce `rejected` for clear matches and `needs_review` for weak or ambiguous matches.
- **Layer 2 (optional external AI model):** a provider adapter classifies title and description. It is enabled only if API access, cost, and privacy are acceptable. Sending seller text to a third party must be stated in the privacy notice.
- Any provider error or timeout results in `needs_review`; there is never automatic approval on failure.
- Every decision is stored (actor, outcome, reason, time) and an administrator can override it.
- Images are not analyzed in this release.

## Alternatives considered
- Approve everything and moderate afterwards: unsafe for prohibited items.
- Manual review only: matches the safety goal but ignores the instructor's request for automation.

## Consequences
- Automated checks make mistakes in both directions; the administrator queue and override are the safety net, and decisions must be explainable.
- A purely keyword-based Layer 1 is not "AI"; whether it satisfies the instructor must be confirmed. Layer 2 exists so the pipeline can use a model without redesign.
- Moderation lists and outcomes need tests with Persian and English examples, including obfuscated spellings where practical.
