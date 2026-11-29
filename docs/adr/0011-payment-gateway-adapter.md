# ADR-0011: Payment through a gateway adapter, simulated first

- **Status:** Proposed
- **Date:** 2026-11-24
- **Documentation mode:** Prospective
- **Decision owners:** Project owner, instructor

## Context
The winner must pay before the seller may ship. A real payment provider needs a merchant account, approval, and compliance work that is unrealistic inside the course period.

## Decision (proposed)
- Define a `PaymentGateway` interface: `createPayment(amount, reference, returnUrl) → { redirectUrl, gatewayReference }` and `verifyPayment(gatewayReference) → { status, amount }`.
- First implementation: a **simulated gateway** with its own fake payment page (success and failure buttons), clearly labelled as a simulation in the UI.
- A real gateway adapter is optional and later. Many Iranian gateways work in Rial while this project stores Toman; the adapter converts at its edge. This must be checked for the chosen gateway.
- Verification is idempotent: verifying the same payment twice changes nothing. The settlement becomes `paid` only after server-side verification, never from the browser's redirect alone.
- No card data is stored or handled by the project.

## Alternatives considered
- Real gateway now: blocked by registration and time.
- No payment (just a "paid" button): too far from the instructor's request.

## Consequences
- The demo shows the full flow without real money; the label prevents misleading users.
- Switching to a real gateway changes one adapter and its configuration.
- Refunds, disputes, and payouts to sellers are out of scope for this release.
- The same adapter is used to pay penalty fines (ADR-0010), so one verification flow covers both purchases and fines.
