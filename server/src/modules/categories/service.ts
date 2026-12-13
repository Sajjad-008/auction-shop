import { randomBytes } from "node:crypto";
import type { CategoryRow } from "../../db/types.js";
import { AppError, messages } from "../../errors.js";
import type { CategoriesRepository } from "./repository.js";
import type { CreateCategoryInput, UpdateCategoryInput } from "./schemas.js";
import {
  MAX_DEPTH,
  aggregateCounts,
  isInSubtree,
  subtreeHeight,
  visibleCategories,
} from "./tree.js";

const notFound = () =>
  new AppError(404, "CATEGORY_NOT_FOUND", messages.categoryNotFound);
const tooDeep = () =>
  new AppError(409, "CATEGORY_TOO_DEEP", messages.categoryTooDeep);
const unknownParent = () =>
  new AppError(422, "VALIDATION_ERROR", messages.validation, {
    parentSlug: messages.categoryNotFound,
  });

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code: unknown }).code === "23505";

export const createCategoriesService = (repo: CategoriesRepository) => {
  const slugOf = (rows: CategoryRow[]) =>
    new Map(rows.map((row) => [row.id, row.slug]));

  const listAdmin = async () => {
    const [rows, totals] = await Promise.all([
      repo.listAll(),
      repo.totalCounts(),
    ]);
    const slugs = slugOf(rows);
    return rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      parentSlug:
        row.parent_id === null ? null : (slugs.get(row.parent_id) ?? null),
      depth: row.depth,
      isActive: row.is_active,
      position: row.position,
      childCount: rows.filter((other) => other.parent_id === row.id).length,
      auctionCount: totals.get(row.id) ?? 0,
    }));
  };

  const adminOne = async (slug: string) => {
    const found = (await listAdmin()).find((item) => item.slug === slug);
    if (!found) throw notFound();
    return found;
  };

  const mustFind = async (
    slug: string,
  ): Promise<{ rows: CategoryRow[]; node: CategoryRow }> => {
    const rows = await repo.listAll();

    console.log("MUST FIND:", slug);
    console.log(
      "AVAILABLE SLUGS:",
      rows.map((row) => row.slug),
    );

    const node = rows.find((row) => row.slug === slug);
    if (!node) throw notFound();

    return { rows, node };
  };

  return {
    async listPublic() {
      const all = await repo.listAll();
      const rows = visibleCategories(all);
      const totals = aggregateCounts(rows, await repo.publicCounts());
      const slugs = slugOf(all);
      return rows.map((row) => ({
        slug: row.slug,
        name: row.name,
        parentSlug:
          row.parent_id === null ? null : (slugs.get(row.parent_id) ?? null),
        depth: row.depth,
        count: totals.get(row.id) ?? 0,
      }));
    },

    listAdmin,

    async create(input: CreateCategoryInput) {
      const rows = await repo.listAll();
      let parent: CategoryRow | undefined;
      if (input.parentSlug) {
        parent = rows.find((row) => row.slug === input.parentSlug);
        if (!parent) throw unknownParent();
        if (parent.depth + 1 > MAX_DEPTH) throw tooDeep();
      }

      const slug = input.slug ?? `cat-${randomBytes(4).toString("hex")}`;
      try {
        await repo.insert({ slug, name: input.name, parent });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new AppError(
            409,
            "CATEGORY_SLUG_TAKEN",
            messages.categorySlugTaken,
          );
        }
        throw error;
      }
      return adminOne(slug);
    },

    async update(slug: string, patch: UpdateCategoryInput) {
      const { node } = await mustFind(slug);
      await repo.update(node.id, patch);
      return adminOne(slug);
    },

    async move(slug: string, parentSlug: string | null) {
      const { rows, node } = await mustFind(slug);

      console.log("MOVE SLUG:", slug);
      console.log(
        "AVAILABLE SLUGS:",
        rows.map((row) => row.slug),
      );

      let parent: CategoryRow | undefined;

      if (parentSlug !== null) {
        parent = rows.find((row) => row.slug === parentSlug);

        console.log("MOVE PARENT:", parentSlug, parent?.slug);

        if (!parent) throw unknownParent();

        if (isInSubtree(node, parent)) {
          throw new AppError(409, "CATEGORY_CYCLE", messages.categoryCycle);
        }
      }

      const newDepth = (parent?.depth ?? 0) + 1;

      if (newDepth + subtreeHeight(rows, node) - 1 > MAX_DEPTH) {
        throw tooDeep();
      }

      await repo.move(node, parent);

      return adminOne(slug);
    },

    async remove(slug: string): Promise<void> {
      const { rows, node } = await mustFind(slug);
      const totals = await repo.totalCounts();
      const hasChildren = rows.some((row) => row.parent_id === node.id);
      if (hasChildren || (totals.get(node.id) ?? 0) > 0) {
        throw new AppError(
          409,
          "CATEGORY_NOT_EMPTY",
          messages.categoryNotEmpty,
        );
      }
      await repo.remove(node.id);
    },
  };
};

export type CategoriesService = ReturnType<typeof createCategoriesService>;
