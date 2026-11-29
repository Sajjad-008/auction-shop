# Feature Specification — F-026 Category tree (frontend)

- Status: Review
- Documentation mode: Prospective
- Owner: Project owner
- Related backlog item: F-026
- Related ADRs: ADR-0013 (hierarchical categories; the server side is F-027)

## 1. Problem and objective
Categories are five fixed values. The instructor asked for more categories and a tree-style presentation because auctions will become many. This feature introduces a hierarchical category model with sample data and the tree-based UI. Administrator management and API loading come in F-027.

## 2. Actors and permissions
Visitors and buyers (browse); sellers (pick a category when creating an auction).

## 3. User journeys
**Browse:** a visitor expands "الکترونیک" in the sidebar tree → selects "موبایل" → sees auctions of that node and its descendants with a breadcrumb.
**Tree view:** on `/auctions` the visitor switches to "نمای درختی" → sees categories as collapsible groups with their auctions.
**Seller:** a seller opens "ساخت مزایده" → chooses a leaf category in a tree-aware picker.

## 4. Scope
### In scope
- Hierarchical category model with sample data (about 7 roots, 3–5 children each, some third-level nodes; maximum depth 4).
- Category helper functions (tree building, descendants, counts, breadcrumb).
- Sidebar tree (expand/collapse, keyboard operable, counts).
- `/category/:slug` showing descendants and a breadcrumb.
- A "tree view" mode on `/auctions` grouping auctions by category path.
- Tree-aware picker in the seller form (leaves only).
- Search category filter using the tree.
### Out of scope
- Server storage and administrator editing (F-027).
- Drag and drop reordering.

## 5. Functional requirements
- **FR-CT-001** A category has `id`, `slug`, `name`, `parentId` (nullable); depth is at most four.
- **FR-CT-002** An auction references one leaf category by slug.
- **FR-CT-005** `getDescendantSlugs(tree, slug)` shall return the node and all descendants; browsing a node shall list their auctions.
- **FR-CT-006** Counts shall include descendants.
- **FR-CT-007** The sidebar shall render the tree with `role="tree"`, `aria-expanded`, and keyboard support (arrow keys, Enter, Home/End where practical); the active branch is expanded by default.
- **FR-CT-008** The category page shall show a breadcrumb from the root to the node.
- **FR-CT-009** The auction list shall offer a flat view and a tree view; the choice is remembered for the session.
- **FR-CT-010** The tree view shall group auctions under category headings, show per-group counts, collapse groups, and show the first six auctions of a group with a "show all" link.
- **FR-CT-011** The seller form shall accept only leaf categories.
- **FR-CT-012** The replaced fixed category type shall not remain in the code (`CategoryKey` becomes a slug string).

## 6. Business rules
BR-019 (tree, one leaf per auction).

## 7. UX behavior
Both themes; RTL; counts as small badges; empty groups hidden; very long names truncated with a tooltip.

## 8. Data impact
`types.ts` (category types), `data/categories.ts` (tree), `data/auctions.ts` (leaf slugs). `localStorage` data created earlier (seller auctions with old category keys) must keep working; unknown slugs are shown under "سایر".

## 9. Security and privacy
None.

## 10. Edge cases
Unknown or removed category slug; node with no auctions; deepest level; very large counts; keyboard-only users; a seller auction stored with an old key.

## 11. Acceptance criteria
1. **Given** the sample tree, **when** a node is selected, **then** its page lists auctions of the node and all descendants.
2. **Given** a parent node, **then** its count equals the sum of its descendants' auctions.
3. **Given** a keyboard, **then** the tree can be expanded, collapsed, and activated without a mouse.
4. **Given** the tree view, **then** auctions are grouped under category headings, and groups can be collapsed.
5. **Given** the seller form, **then** non-leaf categories cannot be chosen.
6. **Given** an auction with an unknown slug, **then** it appears under "سایر" and nothing crashes.
7. **Given** the breadcrumb, **then** each ancestor links to its category page.
8. **Given** both themes and 360 px, **then** the tree is usable.

## 12. Test strategy
TDD: unit tests for the helper functions (tree building from a flat list, descendants, counts, breadcrumb, leaf check, unknown slug); component tests for the sidebar tree (expansion, `aria-expanded`, keyboard) and the seller picker; manual visual checks.

## 13. Dependencies and open questions
Depends on F-002 and F-009. Open: whether "tree view" in the instructor's request means this grouped view, the sidebar tree, or both (default: both).

## 14. Definition of Ready
- [x] Task-List entry
- [x] SPEC and PLAN
- [x] ADR-0013 written (server side later)
- [x] Testable acceptance criteria
