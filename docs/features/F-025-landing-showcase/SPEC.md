# Feature Specification — F-025 Landing page auction showcase

- Status: Review
- Documentation mode: Prospective
- Owner: Project owner
- Related backlog item: F-025
- Related ADRs: none required (UI only; no boundary or data change)

## 1. Problem and objective
The landing page shows only one featured auction. The instructor asked for several auctions side by side so that a visitor understands the different states of an auction (competing, ending soon, ended) before signing up.

## 2. Actors and permissions
Visitors and logged-in users. Public content.

## 3. User journeys
**Primary:** a visitor scrolls the landing page → sees a "مزایده‌ها در یک نگاه" section with up to six auction cards and a legend of the three states → opens one auction or presses "مشاهده‌ی همه".
**Alternative:** fewer than six auctions exist → all are shown; none exist → the section is hidden.

## 4. Scope
### In scope
- A landing section with up to six auction cards in a responsive grid.
- A state chip on every card and a legend explaining the states.
- A pure selection function that chooses which auctions to show.
### Out of scope
- Server-side selection (an API endpoint can replace the function later).
- Changes to the hero's featured auction.

## 5. Functional requirements
- **FR-LP-001** The section shall show up to six auctions chosen by `pickShowcase(auctions, now)`.
- **FR-LP-002** Selection order: the two running auctions ending soonest; then the two running auctions with the most bids among the rest; then the newest remaining running auction; then one ended auction. Missing slots are filled from the remaining running auctions; no auction appears twice.
- **FR-LP-003** Each card shall show image, title, current price, bid count, countdown (or "ended"), and a state chip.
- **FR-LP-004** States: `ending-soon` (running, less than two hours left), `running` (otherwise), `ended`. State is computed by `getAuctionState(auction, now)`.
- **FR-LP-005** A legend shall explain the three states in formal Persian.
- **FR-LP-006** Each card links to the auction detail page; a link "مشاهده‌ی همه" goes to `/auctions`.
- **FR-LP-007** Layout: 1 column below 640 px, 2 columns on tablets, 3 on desktop; both themes.

## 6. Business rules
The two-hour threshold matches the "ending soon" filter on the active-auctions page (shared constant).

## 7. UX behavior
Compact cards (no bid form); the ended card is visually muted. The section sits between the hero and "how it works".

## 8. Data impact
None. Uses the auctions already passed to the landing page.

## 9. Security and privacy
Public data only; bidder names are not shown.

## 10. Edge cases
No auctions; only ended auctions; fewer than six; ties in end time or bid count (ordered by id for determinism); an auction ending while the page is open (the card's countdown shows "ended"; selection is not recomputed until the next render).

## 11. Acceptance criteria
1. **Given** six or more auctions including one ended, **then** exactly six cards are shown, including the ended one.
2. **Given** fewer than six auctions, **then** all are shown without duplicates.
3. **Given** no auctions, **then** the section is not rendered.
4. **Given** a running auction with 90 minutes left, **then** its chip says "ending soon"; with 3 hours left, "running".
5. **Given** the legend, **then** all three states are explained.
6. **Given** a card, **then** it links to `/auction/<id>`.
7. **Given** the dark theme and a 360 px width, **then** the section is readable and has no horizontal scroll.

## 12. Test strategy
TDD with Vitest and a fixed clock: unit tests for `getAuctionState` and `pickShowcase` (selection order, deduplication, determinism, fewer-than-six, empty); component test for the section (card count, chip text, links). Visual checks are manual.

## 13. Dependencies and open questions
Depends on F-002 and F-009. Open: none.

## 14. Definition of Ready
- [x] Task-List entry
- [x] SPEC and PLAN
- [x] ADR review: none needed
- [x] Testable acceptance criteria
