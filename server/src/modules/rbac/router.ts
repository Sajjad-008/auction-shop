import { Router } from "express";
import { AppError, messages } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import { createRoleSchema, parseWith, updateRoleSchema } from "./schemas.js";
import type { RbacService } from "./service.js";

const parseId = (
  value: string | string[],
  code: string,
  message: string,
): number => {
  if (typeof value !== "string") {
    throw new AppError(404, code, message);
  }

  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(404, code, message);
  }

  return id;
};

const roleId = (value: string | string[]) =>
  parseId(value, "ROLE_NOT_FOUND", messages.roleNotFound);

const userId = (value: string | string[]) =>
  parseId(value, "USER_NOT_FOUND", messages.userNotFound);

// مسیرها کامل‌اند و روی /api/v1 سوار می‌شوند
export const createRbacRouter = ({
  service,
  auth,
}: {
  service: RbacService;
  auth: Auth;
}) => {
  const router = Router();

  router.get(
    "/admin/permissions",
    auth.requirePermission("roles.view"),
    async (_req, res) => {
      res.json({ items: await service.listPermissions() });
    },
  );

  router.get(
    "/admin/roles",
    auth.requirePermission("roles.view"),
    async (_req, res) => {
      res.json({ items: await service.listRoles() });
    },
  );

  router.post(
    "/admin/roles",
    auth.requirePermission("roles.create"),
    async (req, res) => {
      const input = parseWith(createRoleSchema, req.body);
      res
        .status(201)
        .json({ role: await service.createRole(getUser(res)!, input) });
    },
  );

  router.patch(
    "/admin/roles/:id",
    auth.requirePermission("roles.update"),
    async (req, res) => {
      const patch = parseWith(updateRoleSchema, req.body);
      res.json({
        role: await service.updateRole(
          getUser(res)!,
          roleId(req.params.id),
          patch,
        ),
      });
    },
  );

  router.delete(
    "/admin/roles/:id",
    auth.requirePermission("roles.delete"),
    async (req, res) => {
      await service.deleteRole(getUser(res)!, roleId(req.params.id));
      res.status(204).end();
    },
  );

  router.post(
    "/admin/users/:id/roles/:roleId",
    auth.requirePermission("roles.assign"),
    async (req, res) => {
      res.json(
        await service.assignRole(
          getUser(res)!,
          userId(req.params.id),
          roleId(req.params.roleId),
        ),
      );
    },
  );

  router.delete(
    "/admin/users/:id/roles/:roleId",
    auth.requirePermission("roles.assign"),
    async (req, res) => {
      res.json(
        await service.revokeRole(
          getUser(res)!,
          userId(req.params.id),
          roleId(req.params.roleId),
        ),
      );
    },
  );

  return router;
};
