import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { messages, sendError } from "../../errors.js";
import {
  SESSION_COOKIE,
  getUser,
  readCookie,
  sessionCookieOptions,
} from "./auth.middleware.js";
import type { Auth } from "./auth.middleware.js";
import { loginSchema, parseWith, registerSchema } from "./schemas.js";
import type { IdentityService } from "./service.js";

export interface AuthRouterDeps {
  identity: IdentityService;
  auth: Auth;
  secureCookies: boolean;
  limits: { windowMs: number; limit: number };
}

export const createAuthRouter = ({
  identity,
  auth,
  secureCookies,
  limits,
}: AuthRouterDeps) => {
  const router = Router();

  const limiter = rateLimit({
    windowMs: limits.windowMs,
    limit: limits.limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      sendError(res, 429, "TOO_MANY_REQUESTS", messages.tooManyRequests);
    },
  });

  router.post("/register", limiter, async (req, res) => {
    const input = parseWith(registerSchema, req.body);
    const { user, token } = await identity.register(input);
    res.cookie(
      SESSION_COOKIE,
      token,
      sessionCookieOptions(secureCookies, identity.ttlMs),
    );
    res.status(201).json({ user });
  });

  router.post("/login", limiter, async (req, res) => {
    const input = parseWith(loginSchema, req.body);
    const { user, token } = await identity.login(input);
    res.cookie(
      SESSION_COOKIE,
      token,
      sessionCookieOptions(secureCookies, identity.ttlMs),
    );
    res.json({ user });
  });

  router.post("/logout", async (req, res) => {
    await identity.logout(readCookie(req.headers.cookie, SESSION_COOKIE));
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(secureCookies));
    res.status(204).end();
  });

  router.get("/me", auth.requireAuth, (_req, res) => {
    res.json({ user: getUser(res) });
  });

  return router;
};
