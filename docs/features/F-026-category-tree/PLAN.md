# Implementation Plan — F-026 Category tree (frontend)

- Status: Draft
- Documentation mode: Prospective
- Related SPEC: `SPEC.md`
- Related ADRs: ADR-0013

## 1. Implementation approach
Store categories as a flat list with `parentId`, build the tree with pure helpers, and render it in three places (sidebar, grouped list view, seller picker) from one source. Replace the fixed union type with a slug string.

## 2. Ordered tasks
1. **Helpers.** Red: `utils/categoryTree.test.ts` (build tree, descendants, counts, breadcrumb, leaf check, unknown slug). Green: `utils/categoryTree.ts`.
2. **Model and data.** Update `types.ts` (category type, slug string), `data/categories.ts` (about 40 sample nodes), and `data/auctions.ts` (leaf slugs; add sample auctions if some leaves are empty).
3. **Fix compile errors** from the type change (search box, sidebar, seller form, layout titles, notification titles); `npm run typecheck` must pass.
4. **Sidebar tree.** Red: `components/sidebar/CategoryTree.test.tsx` (render, expand, `aria-expanded`, keyboard). Green: `CategoryTree.tsx`; use it in `Sidebar.tsx`.
5. **Category page.** Descendant listing and breadcrumb (`pages/Home.tsx` or a new `CategoryPage`).
6. **Tree view on `/auctions`.** Red: component test for grouping and collapse; Green: `components/auction/AuctionTreeView.tsx` and the view switch.
7. **Seller picker.** Red: leaf-only test; Green: `components/seller/CategoryPicker.tsx`, used by `NewAuction.tsx`.
8. **Search filter** uses the tree (descendants included).
9. **Backward compatibility:** map unknown stored slugs to "سایر".
10. Manual verification (keyboard, themes, 360 px); update Task-List and SRS statuses (FR-DS-008, FR-CT-001/002/005–011).

## 3. Database and migration plan
None (F-027).

## 4. API and frontend plan
Frontend only; the helper API is designed so that loading the list from the server later changes only the data source.

## 5. Test plan
As in SPEC §12.

## 6. Observability and operations
None.

## 7. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Type change touches many files | Step 3 fixes them in one pass with the type checker as a guide |
| Accessibility of the tree | Follow the ARIA tree pattern; test keyboard behavior |
| Old `localStorage` data | Step 9 plus a test |

## 8. Rollout and rollback
Branch `feature/category-tree`; Pull Request to `dev`; rollback by revert.

## 9. Completion checklist
- [ ] Tests committed first, then implementation.
- [ ] `npm test`, `npm run typecheck`, `npm run build` pass.
- [ ] Keyboard, themes, and 360 px checked.
- [ ] Docs and Task-List updated.

## 10. Deviations
None expected.
