import type { Request, RequestHandler, Response } from "express";
import { AppError, messages } from "../../errors.js";
import type { IdentityService, PublicUser } from "./service.js";

export const SESSION_COOKIE = "ojbaha_session";

export const readCookie = (
  header: string | undefined,
  name: string,
): string | undefined => {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key !== name) continue;
    const value = rest.join("=");
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return undefined;
};

export const sessionCookieOptions = (secure: boolean, maxAge?: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure,
  path: "/",
  ...(maxAge === undefined ? {} : { maxAge }),
});

export const getUser = (res: Response): PublicUser | undefined =>
  res.locals.user as PublicUser | undefined;

export const createAuth = (identity: IdentityService) => {
  const load = async (req: Request, res: Response): Promise<void> => {
    res.locals.user = await identity.authenticate(
      readCookie(req.headers.cookie, SESSION_COOKIE),
    );
  };

  // کاربر را اگر واردشده باشد می‌گذارد، وگرنه بدون خطا رد می‌شود
  const optionalAuth: RequestHandler = async (req, res, next) => {
    await load(req, res);
    next();
  };

  const requireAuth: RequestHandler = async (req, res, next) => {
    await load(req, res);
    if (!getUser(res)) {
      next(new AppError(401, "UNAUTHENTICATED", messages.unauthenticated));
      return;
    }
    next();
  };

  const guard =
    (allowed: (user: PublicUser) => boolean): RequestHandler =>
    async (req, res, next) => {
      await load(req, res);
      const user = getUser(res);
      if (!user) {
        next(new AppError(401, "UNAUTHENTICATED", messages.unauthenticated));
        return;
      }
      if (!allowed(user)) {
        next(new AppError(403, "FORBIDDEN", messages.forbidden));
        return;
      }
      next();
    };

  // رد پیش‌فرض: کاربر باید دست‌کم یکی از مجوزهای فهرست را داشته باشد
  const requirePermission = (...permissions: string[]): RequestHandler =>
    guard((user) =>
      permissions.some((permission) => user.permissions.includes(permission)),
    );

  const requireRole = (...roles: string[]): RequestHandler =>
    guard((user) => roles.some((role) => user.roles.includes(role)));

  return { optionalAuth, requireAuth, requirePermission, requireRole };
};

export type Auth = ReturnType<typeof createAuth>;
