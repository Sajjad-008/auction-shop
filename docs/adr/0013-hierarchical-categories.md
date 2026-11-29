# ADR-0013: Hierarchical, administrator-managed categories

- **Status:** Proposed
- **Date:** 2026-11-24
- **Documentation mode:** Prospective
- **Decision owners:** Project owner

## Context
Categories are a fixed list of five values in a TypeScript union. The instructor asked for more categories that are dynamic, and for tree-style browsing because auctions will become many.

## Decision (proposed)
- Store categories in a table: `id`, `slug` (unique), `name`, `parent_id` (nullable), `path` (for example `/3/12/40/`), `depth` (≤ 4), `position`, `is_active`.
- An auction references exactly one **leaf** category by `category_id`.
- Listing by category returns the node and all descendants (by `path` prefix or a recursive query, both available in PostgreSQL). Counts are computed per node.
- Administrators create, rename, reorder, move, deactivate, and delete categories. Deleting a category that has auctions or children is rejected; moving updates `path` of the subtree in one transaction.
- In the frontend the union type is replaced by a string slug and the category list becomes data. Until the API exists (F-027), the tree is sample data (F-026).
- The tree UI follows the ARIA tree pattern (keyboard expand and collapse, `aria-expanded`, `aria-selected`).

## Alternatives considered
- Closure table: fast subtree queries but heavier to maintain for a small tree.
- Flat tags: do not support the tree browsing that was requested.

## Consequences
- Search, filters, seller forms, and navigation must read categories from one source.
- The seller picks a leaf; parents are only for browsing.
- Moving a category with many descendants rewrites many paths; acceptable at the expected size.
