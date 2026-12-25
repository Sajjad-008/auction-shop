import { Router } from "express";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import { orderListQuerySchema, parseWith } from "./schemas.js";
import type { DashboardService } from "./service.js";

export const createDashboardRouter = ({
  service,
  auth,
}: {
  service: DashboardService;
  auth: Auth;
}) => {
  const router = Router();

  router.get(
    "/admin/stats",
    auth.requirePermission("dashboard.view"),
    async (_req, res) => {
      res.json(await service.adminStats());
    },
  );

  router.get(
    "/admin/orders",
    auth.requirePermission("orders.view_all"),
    async (req, res) => {
      res.json(
        await service.listOrders(parseWith(orderListQuerySchema, req.query)),
      );
    },
  );

  router.get(
    "/seller/stats",
    auth.requirePermission("auctions.view_own"),
    async (_req, res) => {
      res.json(await service.sellerStats(getUser(res)!));
    },
  );

  router.get(
    "/me/stats",
    auth.requirePermission("bids.view_own"),
    async (_req, res) => {
      res.json(await service.buyerStats(getUser(res)!));
    },
  );

  return router;
};
