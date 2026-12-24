import { Router } from "express";
import { AppError, messages } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import { parseWith, suspendSchema, userListQuerySchema } from "./schemas.js";
import type { UsersService } from "./service.js";

const parseId = (value: string | string[]): number => {
  if (typeof value !== "string") {
    throw new AppError(404, "USER_NOT_FOUND", messages.userNotFound);
  }

  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(404, "USER_NOT_FOUND", messages.userNotFound);
  }

  return id;
};

// مسیرها کامل‌اند و روی /api/v1 سوار می‌شوند
export const createUsersRouter = ({
  service,
  auth,
}: {
  service: UsersService;
  auth: Auth;
}) => {
  const router = Router();

  router.get(
    "/admin/users",
    auth.requirePermission("users.view"),
    async (req, res) => {
      res.json(await service.list(parseWith(userListQuerySchema, req.query)));
    },
  );

  router.post(
    "/admin/users/:id/suspend",
    auth.requirePermission("users.suspend"),
    async (req, res) => {
      const { reason } = parseWith(suspendSchema, req.body);
      res.json({
        user: await service.suspend(
          getUser(res)!,
          parseId(req.params.id),
          reason,
        ),
      });
    },
  );

  router.post(
    "/admin/users/:id/reactivate",
    auth.requirePermission("users.activate"),
    async (req, res) => {
      res.json({
        user: await service.reactivate(getUser(res)!, parseId(req.params.id)),
      });
    },
  );

  return router;
};
