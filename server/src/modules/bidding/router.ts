import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { AppError, messages, sendError } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import {
  IDEMPOTENCY_KEY_PATTERN,
  parseWith,
  placeBidSchema,
} from "./schemas.js";
import type { BiddingService } from "./service.js";

interface Deps {
  service: BiddingService;
  auth: Auth;
  limits: { windowMs: number; limit: number };
}

const parseId = (value: string | string[]): number => {
  const rawValue = Array.isArray(value) ? value[0] : value;
  const id = Number(rawValue);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(404, "AUCTION_NOT_FOUND", messages.auctionNotFound);
  }
  return id;
};

export const createBiddingRouter = ({ service, auth, limits }: Deps) => {
  const router = Router();

  const limiter = rateLimit({
    windowMs: limits.windowMs,
    limit: limits.limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (_req, res) => String(getUser(res)?.id ?? "anonymous"),
    handler: (_req, res) => {
      sendError(res, 429, "TOO_MANY_REQUESTS", messages.tooManyRequests);
    },
  });

  router.post(
    "/:id/bids",
    auth.requirePermission("bids.place"),
    limiter,
    async (req, res) => {
      const auctionId = parseId(req.params.id);

      const key = req.header("idempotency-key");
      if (!key || !IDEMPOTENCY_KEY_PATTERN.test(key)) {
        throw new AppError(
          400,
          "IDEMPOTENCY_KEY_INVALID",
          messages.idempotencyInvalid,
        );
      }
      const { amount } = parseWith(placeBidSchema, req.body);

      const result = await service.placeBid(
        getUser(res)!,
        auctionId,
        amount,
        key,
      );
      if (result.replayed) res.set("Idempotent-Replay", "true");
      res.status(result.replayed ? 200 : 201).json(result.response);
    },
  );

  return router;
};
