import { Router } from "express";
import { AppError, messages } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import { addressSchema, parseWith, paymentResultSchema } from "./schemas.js";
import type { SettlementsService } from "./service.js";

interface Deps {
  service: SettlementsService;
  auth: Auth;
}

const parseId = (value: string | string[]): number => {
  if (typeof value !== "string") {
    throw new AppError(
      404,
      "SETTLEMENT_NOT_FOUND",
      messages.settlementNotFound,
    );
  }
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(
      404,
      "SETTLEMENT_NOT_FOUND",
      messages.settlementNotFound,
    );
  }
  return id;
};

const parseReference = (value: string | string[]): string => {
  if (typeof value !== "string" || value.length < 8 || value.length > 100) {
    throw new AppError(404, "PAYMENT_NOT_FOUND", messages.paymentNotFound);
  }
  return value;
};

export const createSettlementsRouter = ({ service, auth }: Deps) => {
  const router = Router();

  router.get(
    "/me/settlements",
    auth.requirePermission("purchases.manage"),
    async (_req, res) => {
      res.json({ items: await service.listForWinner(getUser(res)!) });
    },
  );

  router.get(
    "/seller/settlements",
    auth.requirePermission("sales.manage"),
    async (_req, res) => {
      res.json({ items: await service.listForSeller(getUser(res)!) });
    },
  );

  router.get("/settlements/:id", auth.requireAuth, async (req, res) => {
    res.json({
      settlement: await service.getDetail(
        parseId(req.params.id),
        getUser(res)!,
      ),
    });
  });

  router.put(
    "/settlements/:id/address",
    auth.requirePermission("purchases.manage"),
    async (req, res) => {
      const input = parseWith(addressSchema, req.body);
      res.json({
        settlement: await service.saveAddress(
          parseId(req.params.id),
          getUser(res)!,
          input,
        ),
      });
    },
  );

  router.post(
    "/settlements/:id/pay",
    auth.requirePermission("purchases.manage"),
    async (req, res) => {
      res
        .status(201)
        .json(
          await service.startPayment(parseId(req.params.id), getUser(res)!),
        );
    },
  );

  router.post(
    "/settlements/:id/ship",
    auth.requirePermission("sales.manage"),
    async (req, res) => {
      res.json({
        settlement: await service.ship(parseId(req.params.id), getUser(res)!),
      });
    },
  );

  router.post(
    "/settlements/:id/confirm",
    auth.requirePermission("purchases.manage"),
    async (req, res) => {
      res.json({
        settlement: await service.confirm(
          parseId(req.params.id),
          getUser(res)!,
        ),
      });
    },
  );

  router.get(
    "/payments/:ref",
    auth.requirePermission("purchases.manage", "penalties.pay_own"),
    async (req, res) => {
      res.json({
        payment: await service.getPayment(
          parseReference(req.params.ref),
          getUser(res)!,
        ),
      });
    },
  );

  router.post(
    "/payments/:ref/result",
    auth.requirePermission("purchases.manage", "penalties.pay_own"),
    async (req, res) => {
      const { outcome } = parseWith(paymentResultSchema, req.body);
      res.json(
        await service.submitResult(
          parseReference(req.params.ref),
          getUser(res)!,
          outcome,
        ),
      );
    },
  );

  return router;
};
