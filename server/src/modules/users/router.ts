import { Router } from "express";
import { AppError, messages } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import { parseWith, suspendSchema, userListQuerySchema } from "./schemas.js";
import type { UsersService } from "./service.js";

const parseId = (value: string | string[]): number => {
  if (Array.isArray(value))
    throw new AppError(404, "USER_NOT_FOUND", messages.userNotFound);
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1)
    throw new AppError(404, "USER_NOT_FOUND", messages.userNotFound);
  return id;
};

export const createUsersRouter = ({
  service,
  auth,
}: {
  service: UsersService;
  auth: Auth;
}) => {
  const router = Router();
  const admin = auth.requireRole("admin");

  router.get("/admin/users", admin, async (req, res) => {
    res.json(await service.list(parseWith(userListQuerySchema, req.query)));
  });

  router.post("/admin/users/:id/suspend", admin, async (req, res) => {
    const { reason } = parseWith(suspendSchema, req.body);
    res.json({
      user: await service.suspend(
        getUser(res)!,
        parseId(req.params.id),
        reason,
      ),
    });
  });

  router.post("/admin/users/:id/reactivate", admin, async (req, res) => {
    res.json({
      user: await service.reactivate(getUser(res)!, parseId(req.params.id)),
    });
  });

  return router;
};
