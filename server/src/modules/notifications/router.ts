import { Router } from "express";
import { AppError, messages } from "../../errors.js";
import { getUser } from "../identity/auth.middleware.js";
import type { Auth } from "../identity/auth.middleware.js";
import type { NotificationsService } from "./service.js";

const parseId = (value: string | string[]): number => {
  if (Array.isArray(value)) {
    throw new AppError(
      404,
      "NOTIFICATION_NOT_FOUND",
      messages.notificationNotFound,
    );
  }

  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) {
    throw new AppError(
      404,
      "NOTIFICATION_NOT_FOUND",
      messages.notificationNotFound,
    );
  }
  return id;
};

export const createNotificationsRouter = ({
  service,
  auth,
}: {
  service: NotificationsService;
  auth: Auth;
}) => {
  const router = Router();

  router.get("/me/notifications", auth.requireAuth, async (_req, res) => {
    res.json(await service.list(getUser(res)!));
  });

  router.post(
    "/me/notifications/read-all",
    auth.requireAuth,
    async (_req, res) => {
      await service.markAllRead(getUser(res)!);
      res.status(204).end();
    },
  );

  router.post(
    "/me/notifications/:id/read",
    auth.requireAuth,
    async (req, res) => {
      await service.markRead(getUser(res)!, parseId(req.params.id));
      res.status(204).end();
    },
  );

  router.delete("/me/notifications/:id", auth.requireAuth, async (req, res) => {
    await service.remove(getUser(res)!, parseId(req.params.id));
    res.status(204).end();
  });

  return router;
};
