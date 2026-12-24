import { Router } from "express";
import { z } from "zod";
import { AppError, messages } from "../../errors.js";
import { decisionSchema, parseWith } from "../auctions/schemas.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import type { ImageReviewService } from "./service.js";

const querySchema = z.object({
  status: z.enum(["pending", "rejected"]).default("pending"),
});

const parseId = (value: string | string[]): number => {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = Number(raw);

  if (!Number.isInteger(id) || id < 1)
    throw new AppError(404, "IMAGE_NOT_FOUND", messages.imageNotFound);

  return id;
};

export const createImageReviewRouter = ({
  service,
  auth,
}: {
  service: ImageReviewService;
  auth: Auth;
}) => {
  const router = Router();
  const admin = auth.requirePermission("images.review");

  router.get("/admin/images", admin, async (req, res) => {
    const { status } = parseWith(querySchema, req.query);
    res.json({ items: await service.list(status) });
  });

  router.post("/admin/images/:id/decision", admin, async (req, res) => {
    const input = parseWith(decisionSchema, req.body);

    res.json({
      image: await service.decide(getUser(res)!, parseId(req.params.id), input),
    });
  });

  return router;
};
