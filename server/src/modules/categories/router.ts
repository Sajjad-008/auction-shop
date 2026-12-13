import { Router } from "express";
import { AppError, messages } from "../../errors.js";
import type { Auth } from "../identity/auth.middleware.js";
import {
  SLUG_PATTERN,
  createCategorySchema,
  moveCategorySchema,
  parseWith,
  updateCategorySchema,
} from "./schemas.js";
import type { CategoriesService } from "./service.js";

interface Deps {
  service: CategoriesService;
  auth: Auth;
}

const parseSlug = (value: string | string[]): string => {
  const slug = Array.isArray(value) ? value[0] : value;
  if (
    !slug ||
    slug.length < 2 ||
    slug.length > 40 ||
    !SLUG_PATTERN.test(slug)
  ) {
    throw new AppError(404, "CATEGORY_NOT_FOUND", messages.categoryNotFound);
  }
  return slug;
};

export const createCategoriesRouter = ({ service, auth }: Deps) => {
  const router = Router();

  router.get("/categories", async (_req, res) => {
    res.json({ categories: await service.listPublic() });
  });

  router.get(
    "/admin/categories",
    auth.requireRole("admin"),
    async (_req, res) => {
      res.json({ items: await service.listAdmin() });
    },
  );

  router.post(
    "/admin/categories",
    auth.requireRole("admin"),
    async (req, res) => {
      const input = parseWith(createCategorySchema, req.body);
      res.status(201).json({ category: await service.create(input) });
    },
  );

  router.patch(
    "/admin/categories/:slug",
    auth.requireRole("admin"),
    async (req, res) => {
      const patch = parseWith(updateCategorySchema, req.body);
      res.json({
        category: await service.update(parseSlug(req.params.slug), patch),
      });
    },
  );

  router.post(
    "/admin/categories/:slug/move",
    auth.requireRole("admin"),
    async (req, res) => {
      const { parentSlug } = parseWith(moveCategorySchema, req.body);
      res.json({
        category: await service.move(parseSlug(req.params.slug), parentSlug),
      });
    },
  );

  router.delete(
    "/admin/categories/:slug",
    auth.requireRole("admin"),
    async (req, res) => {
      await service.remove(parseSlug(req.params.slug));
      res.status(204).end();
    },
  );

  return router;
};
