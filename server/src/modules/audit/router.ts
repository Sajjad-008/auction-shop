import { Router } from "express";
import type { Auth } from "../identity/auth.middleware.js";
import type { AuditService } from "./service.js";

export const createAuditRouter = ({
  service,
  auth,
}: {
  service: AuditService;
  auth: Auth;
}) => {
  const router = Router();

  router.get(
    "/admin/audit",
    auth.requirePermission("audit.view"),
    async (_req, res) => {
      res.json({ items: await service.list() });
    },
  );

  return router;
};
