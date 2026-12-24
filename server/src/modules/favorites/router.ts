import { Router } from "express";
import { AppError, messages } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import type { FavoritesService } from "./service.js";

const parseId = (value: string | string[]): number => {
  if (typeof value !== "string") {
    throw new AppError(404, "AUCTION_NOT_FOUND", messages.auctionNotFound);
  }

  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(404, "AUCTION_NOT_FOUND", messages.auctionNotFound);
  }
  return id;
};

export const createFavoritesRouter = ({
  service,
  auth,
}: {
  service: FavoritesService;
  auth: Auth;
}) => {
  const router = Router();
  const who = auth.requirePermission("favorites.manage");

  router.get("/me/favorites", who, async (_req, res) => {
    res.json({ items: await service.list(getUser(res)!) });
  });

  router.put("/me/favorites/:id", who, async (req, res) => {
    await service.add(getUser(res)!, parseId(req.params.id));
    res.status(204).end();
  });

  router.delete("/me/favorites/:id", who, async (req, res) => {
    await service.remove(getUser(res)!, parseId(req.params.id));
    res.status(204).end();
  });

  return router;
};
