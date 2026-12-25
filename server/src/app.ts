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
  createMeRouter,
  createSellerAuctionsRouter,
} from "./modules/auctions/router.js";
import type { AuctionsService } from "./modules/auctions/service.js";
import { createHealthRouter } from "./modules/health/health.router.js";
import { createAuth } from "./modules/identity/auth.middleware.js";
import { createAuthRouter } from "./modules/identity/router.js";
import type { IdentityService } from "./modules/identity/service.js";
import { createBiddingRouter } from "./modules/bidding/router.js";
import type { BiddingService } from "./modules/bidding/service.js";
import { createSettlementsRouter } from "./modules/settlements/router.js";
import type { SettlementsService } from "./modules/settlements/service.js";
import { createPenaltiesRouter } from "./modules/penalties/router.js";
import type { PenaltiesService } from "./modules/penalties/service.js";
import { createCategoriesRouter } from "./modules/categories/router.js";
import type { CategoriesService } from "./modules/categories/service.js";
import { createTicketsRouter } from "./modules/tickets/router.js";
import type { TicketsService } from "./modules/tickets/service.js";
import { createFavoritesRouter } from "./modules/favorites/router.js";
import type { FavoritesService } from "./modules/favorites/service.js";
import { createNotificationsRouter } from "./modules/notifications/router.js";
import type { NotificationsService } from "./modules/notifications/service.js";
import { createAuditRouter } from "./modules/audit/router.js";
import type { AuditService } from "./modules/audit/service.js";
import { createUsersRouter } from "./modules/users/router.js";
import type { UsersService } from "./modules/users/service.js";
import { createImageReviewRouter } from "./modules/imagereview/router.js";
import type { ImageReviewService } from "./modules/imagereview/service.js";
import { createTermsRouter } from "./modules/moderation/termsRouter.js";
import type { TermsService } from "./modules/moderation/termsService.js";
import { createRbacRouter } from "./modules/rbac/router.js";
import type { RbacService } from "./modules/rbac/service.js";
import { createDashboardRouter } from "./modules/dashboard/router.js";
import type { DashboardService } from "./modules/dashboard/service.js";

export interface AppDeps {
  config: Config;
  checkDb: () => Promise<boolean>;
  logger?: Logger;
  identity?: IdentityService;
  auctions?: AuctionsService;
  categories?: CategoriesService;
  authRateLimit?: { windowMs: number; limit: number };
  bidding?: BiddingService;
  bidRateLimit?: { windowMs: number; limit: number };
  settlements?: SettlementsService;
  penalties?: PenaltiesService;
  tickets?: TicketsService;
  favorites?: FavoritesService;
  notifications?: NotificationsService;
  users?: UsersService;
  audit?: AuditService;
  moderationTerms?: TermsService;
  imageReview?: ImageReviewService;
  rbac?: RbacService;
  dashboard?: DashboardService;
}

const DEFAULT_AUTH_LIMITS = { windowMs: 15 * 60 * 1000, limit: 20 };
const DEFAULT_BID_LIMITS = { windowMs: 60_000, limit: 30 };

export const createApp = ({
  config,
  checkDb,
  logger = createLogger(config.LOG_LEVEL),
  identity,
  auctions,
  categories,
  authRateLimit = DEFAULT_AUTH_LIMITS,
  bidding,
  bidRateLimit = DEFAULT_BID_LIMITS,
  settlements,
  penalties,
  tickets,
  favorites,
  notifications,
  users,
  audit,
  moderationTerms,
  imageReview,
  rbac,
  dashboard,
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
        secureCookies: config.COOKIE_SECURE
          ? config.COOKIE_SECURE === "true"
          : config.NODE_ENV === "production",
        limits: authRateLimit,
      }),
    );

    if (rbac) {
      app.use("/api/v1", createRbacRouter({ service: rbac, auth }));
    }

    if (dashboard) {
      app.use("/api/v1", createDashboardRouter({ service: dashboard, auth }));
    }

    if (categories) {
      app.use("/api/v1", createCategoriesRouter({ service: categories, auth }));
    }

    if (auctions) {
      const deps = { service: auctions, auth };

      app.use("/api/v1/auctions", createAuctionsRouter(deps));
      app.use("/api/v1/seller", createSellerAuctionsRouter(deps));
      app.use("/api/v1/admin", createAdminAuctionsRouter(deps));
      app.use("/api/v1/me", createMeRouter(deps));
    }

    if (bidding) {
      app.use(
        "/api/v1/auctions",
        createBiddingRouter({ service: bidding, auth, limits: bidRateLimit }),
      );
    }

    if (settlements) {
      app.use(
        "/api/v1",
        createSettlementsRouter({ service: settlements, auth }),
      );
    }

    if (penalties) {
      app.use("/api/v1", createPenaltiesRouter({ service: penalties, auth }));
    }

    if (tickets) {
      app.use("/api/v1", createTicketsRouter({ service: tickets, auth }));
    }

    if (favorites) {
      app.use("/api/v1", createFavoritesRouter({ service: favorites, auth }));
    }

    if (notifications) {
      app.use(
        "/api/v1",
        createNotificationsRouter({ service: notifications, auth }),
      );
    }

    if (users) {
      app.use("/api/v1", createUsersRouter({ service: users, auth }));
    }

    if (audit) {
      app.use("/api/v1", createAuditRouter({ service: audit, auth }));
    }

    if (moderationTerms) {
      app.use("/api/v1", createTermsRouter({ service: moderationTerms, auth }));
    }

    if (imageReview) {
      app.use(
        "/api/v1",
        createImageReviewRouter({ service: imageReview, auth }),
      );
    }
  }

  app.use(notFound);
  app.use(createErrorHandler(logger));

  return app;
};
