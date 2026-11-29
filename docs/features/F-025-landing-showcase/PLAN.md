# Implementation Plan — F-025 Landing page auction showcase

- Status: Draft
- Documentation mode: Prospective
- Related SPEC: `SPEC.md`
- Related ADRs: none needed

## 1. Implementation approach
Add two pure functions to `utils/` (state and selection), a `ShowcaseCard` and a `LandingShowcase` component, and render the section from `Landing.tsx`.

## 2. Ordered tasks
1. **State function.** Red: `utils/auctionState.test.ts` (`ending-soon`, `running`, `ended`, boundary at exactly two hours). Green: `utils/auctionState.ts` with the shared constant `ENDING_SOON_MS`; make the active-auctions filter use the same constant.
2. **Selection function.** Red: `utils/showcase.test.ts` (order, deduplication, fewer than six, only ended, empty, deterministic ties). Green: `utils/showcase.ts`.
3. **Components.** Red: `components/landing/LandingShowcase.test.tsx` (card count, chip text, link targets, hidden when empty). Green: `components/landing/ShowcaseCard.tsx` and `LandingShowcase.tsx` (with the legend).
4. **Landing integration.** Render the section in `pages/Landing.tsx` between the hero and "how it works".
5. **Manual verification** of criteria 5–7 (legend, themes, 360 px).
6. Update `Task-List.md` and the SRS status of FR-DS-007.

## 3. Database and migration plan
None.

## 4. API and frontend plan
Frontend only. Files: `utils/auctionState.ts`, `utils/showcase.ts`, `components/landing/*`, `pages/Landing.tsx`, `pages/ActiveAuctions.tsx` (shared constant).

## 5. Test plan
As in SPEC §12; the fixtures from `src/test/fixtures.ts` are reused.

## 6. Observability and operations
None.

## 7. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Sample data has too few auctions to show variety | Add two sample auctions to `data/auctions.ts` if needed (documented in the PR) |
| Duplicated threshold constants | One shared constant tested in task 1 |

## 8. Rollout and rollback
Branch `feature/landing-showcase`; Pull Request to `dev`; rollback by revert.

## 9. Completion checklist
- [ ] Tests committed first (Red), then implementation (Green).
- [ ] `npm test`, `npm run typecheck`, `npm run build` pass.
- [ ] Themes and 360 px checked.
- [ ] Docs and Task-List updated.

## 10. Deviations
None expected.
