import { Router } from "express";
import { AppError, messages } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import { addTermSchema, parseWith } from "./termsSchemas.js";
import type { TermsService } from "./termsService.js";

const parseId = (value: string | string[]): number => {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = Number(raw);

  if (!Number.isInteger(id) || id < 1)
    throw new AppError(404, "TERM_NOT_FOUND", messages.termNotFound);

  return id;
};

export const createTermsRouter = ({
  service,
  auth,
}: {
  service: TermsService;
  auth: Auth;
}) => {
  const router = Router();
  const admin = auth.requirePermission("terms.manage");

  router.get("/admin/moderation/terms", admin, async (_req, res) => {
    res.json({ items: await service.list() });
  });

  router.post("/admin/moderation/terms", admin, async (req, res) => {
    const input = parseWith(addTermSchema, req.body);
    res.status(201).json({ term: await service.add(getUser(res)!, input) });
  });

  router.delete("/admin/moderation/terms/:id", admin, async (req, res) => {
    await service.remove(getUser(res)!, parseId(req.params.id));
    res.status(204).end();
  });

  return router;
};
