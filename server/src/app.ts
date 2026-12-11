import cors from "cors";
import express from "express";
import type { Express } from "express";
import helmet from "helmet";
import type { Config } from "./config.js";
import { createLogger } from "./logger.js";
import type { Logger } from "./logger.js";
import { createErrorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { createOriginCheck } from "./middleware/originCheck.js";
import { requestId } from "./middleware/requestId.js";
import { createRequestLogger } from "./middleware/requestLogger.js";
import {
  createAdminAuctionsRouter,
  createAuctionsRouter,
  createCategoriesRouter,
  createSellerAuctionsRouter,
} from "./modules/auctions/router.js";
import type { AuctionsService } from "./modules/auctions/service.js";
import { createHealthRouter } from "./modules/health/health.router.js";
import { createAuth } from "./modules/identity/auth.middleware.js";
import { createAuthRouter } from "./modules/identity/router.js";
import type { IdentityService } from "./modules/identity/service.js";

export interface AppDeps {
  config: Config;
  checkDb: () => Promise<boolean>;
  logger?: Logger;
  identity?: IdentityService;
  auctions?: AuctionsService;
  authRateLimit?: { windowMs: number; limit: number };
}

const DEFAULT_AUTH_LIMITS = { windowMs: 15 * 60 * 1000, limit: 20 };

export const createApp = ({
  config,
  checkDb,
  logger = createLogger(config.LOG_LEVEL),
  identity,
  auctions,
  authRateLimit = DEFAULT_AUTH_LIMITS,
}: AppDeps): Express => {
  const app = express();

  app.use(requestId);
  app.use(createRequestLogger(logger));
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) =>
        callback(null, origin === config.CLIENT_ORIGIN),
      credentials: true,
    }),
  );
  app.use(createOriginCheck(config.CLIENT_ORIGIN));
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/v1/health", createHealthRouter(checkDb));

  if (identity) {
    const auth = createAuth(identity);
    app.use(
      "/api/v1/auth",
      createAuthRouter({
        identity,
        auth,
        secureCookies: config.NODE_ENV === "production",
        limits: authRateLimit,
      }),
    );

    if (auctions) {
      const deps = { service: auctions, auth };
      app.use("/api/v1/categories", createCategoriesRouter(deps));
      app.use("/api/v1/auctions", createAuctionsRouter(deps));
      app.use("/api/v1/seller", createSellerAuctionsRouter(deps));
      app.use("/api/v1/admin", createAdminAuctionsRouter(deps));
    }
  }

  app.use(notFound);
  app.use(createErrorHandler(logger));

  return app;
};
