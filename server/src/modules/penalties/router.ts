import { Router } from "express";
import { AppError, messages } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import { parseWith, waiveSchema } from "./schemas.js";
import type { PenaltiesService } from "./service.js";

interface Deps {
  service: PenaltiesService;
  auth: Auth;
}

const parseId = (
  value: string | string[],
  code: string,
  message: string,
): number => {
  const id = Array.isArray(value) ? NaN : Number(value);
  if (!Number.isInteger(id) || id < 1) throw new AppError(404, code, message);
  return id;
};

const penaltyId = (value: string | string[]) =>
  parseId(value, "PENALTY_NOT_FOUND", messages.penaltyNotFound);

export const createPenaltiesRouter = ({ service, auth }: Deps) => {
  const router = Router();

  router.get(
    "/me/penalties",
    auth.requirePermission("penalties.view_own"),
    async (_req, res) => {
      res.json({ items: await service.listMine(getUser(res)!) });
    },
  );

  router.post(
    "/penalties/:id/pay",
    auth.requirePermission("penalties.pay_own"),
    async (req, res) => {
      res
        .status(201)
        .json(
          await service.startPayment(penaltyId(req.params.id), getUser(res)!),
        );
    },
  );

  router.get(
    "/admin/penalties",
    auth.requirePermission("penalties.view_all"),
    async (_req, res) => {
      res.json({ items: await service.listAll() });
    },
  );

  router.post(
    "/admin/penalties/:id/waive",
    auth.requirePermission("penalties.waive"),
    async (req, res) => {
      const { reason } = parseWith(waiveSchema, req.body);
      res.json({
        penalty: await service.waive(
          penaltyId(req.params.id),
          getUser(res)!,
          reason,
        ),
      });
    },
  );

  return router;
};
