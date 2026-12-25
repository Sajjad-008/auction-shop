import dotenv from "dotenv";
import { createApp } from "./app.js";
import { ConfigError, loadConfig } from "./config.js";
import type { Config } from "./config.js";
import { createDb, pingDb } from "./db/connection.js";
import { createLogger } from "./logger.js";

import { createIdentityRepository } from "./modules/identity/repository.js";
import { createIdentityService } from "./modules/identity/service.js";

import { createAuctionsRepository } from "./modules/auctions/repository.js";
import { createAuctionsService } from "./modules/auctions/service.js";
import { createEndingSoonJob } from "./modules/auctions/endingSoon.js";

import { createCategoriesRepository } from "./modules/categories/repository.js";
import { createCategoriesService } from "./modules/categories/service.js";

import { createRuleBasedModerator } from "./modules/moderation/moderator.js";
import { createHttpAiModerator } from "./modules/moderation/aiModerator.js";
import {
  createHttpVisionModerator,
  createLayeredImageModerator,
} from "./modules/moderation/imageModerator.js";
import { createLayeredModerator } from "./modules/moderation/layered.js";
import { createCachedRulesProvider } from "./modules/moderation/rulesProvider.js";
import { createTermsRepository } from "./modules/moderation/termsRepository.js";
import { createTermsService } from "./modules/moderation/termsService.js";

import { createImageReviewRepository } from "./modules/imagereview/repository.js";
import { createImageReviewService } from "./modules/imagereview/service.js";

import { createBiddingRepository } from "./modules/bidding/repository.js";
import { createBiddingService } from "./modules/bidding/service.js";

import { createSimulatedGateway } from "./modules/settlements/gateway.js";
import { createSettlementsRepository } from "./modules/settlements/repository.js";
import { createSettlementsService } from "./modules/settlements/service.js";

import { createPenaltiesRepository } from "./modules/penalties/repository.js";
import { createPenaltiesService } from "./modules/penalties/service.js";

import { createTicketsRepository } from "./modules/tickets/repository.js";
import { createTicketsService } from "./modules/tickets/service.js";

import { createFavoritesRepository } from "./modules/favorites/repository.js";
import { createFavoritesService } from "./modules/favorites/service.js";

import { createNotifier } from "./modules/notifications/notifier.js";
import { createNotificationsRepository } from "./modules/notifications/repository.js";
import { createNotificationsService } from "./modules/notifications/service.js";

import { createAuditor } from "./modules/audit/auditor.js";
import { createAuditRepository } from "./modules/audit/repository.js";
import { createAuditService } from "./modules/audit/service.js";

import { createUsersRepository } from "./modules/users/repository.js";
import { createUsersService } from "./modules/users/service.js";

import { createRbacRepository } from "./modules/rbac/repository.js";
import { createRbacService } from "./modules/rbac/service.js";

import { createDashboardRepository } from "./modules/dashboard/repository.js";
import { createDashboardService } from "./modules/dashboard/service.js";

dotenv.config({ quiet: true });

const start = (): void => {
  let config: Config;

  try {
    config = loadConfig(process.env);
  } catch (error) {
    console.error(
      error instanceof ConfigError ? error.message : "Configuration error",
    );
    process.exit(1);
  }

  const logger = createLogger(config.LOG_LEVEL);
  const db = createDb(config.DATABASE_URL);

  const notificationsRepo = createNotificationsRepository(db);

  const notifier = createNotifier(notificationsRepo, (error) =>
    logger.warn("notification_failed", {
      message: error instanceof Error ? error.message : "unknown",
    }),
  );

  const auditRepo = createAuditRepository(db);

  const auditor = createAuditor(auditRepo, (error) =>
    logger.warn("audit_failed", {
      message: error instanceof Error ? error.message : "unknown",
    }),
  );

  const checkDb = async (): Promise<boolean> => {
    try {
      return await pingDb(db);
    } catch (error) {
      logger.warn("database_check_failed", {
        message: error instanceof Error ? error.message : "unknown",
      });
      return false;
    }
  };

  const identity = createIdentityService(createIdentityRepository(db));

  const tickets = createTicketsService(createTicketsRepository(db), {
    notifier,
  });

  const termsRepo = createTermsRepository(db);
  const rulesProvider = createCachedRulesProvider(termsRepo);

  const ai =
    config.AI_MODERATION_URL && config.AI_MODERATION_MODEL
      ? createHttpAiModerator({
          url: config.AI_MODERATION_URL,
          apiKey: config.AI_MODERATION_KEY,
          model: config.AI_MODERATION_MODEL,
          timeoutMs: config.AI_MODERATION_TIMEOUT_MS,
        })
      : undefined;

  const visionAi =
    config.AI_MODERATION_URL && config.AI_VISION_MODEL
      ? createHttpVisionModerator({
          url: config.AI_MODERATION_URL,
          apiKey: config.AI_MODERATION_KEY,
          model: config.AI_VISION_MODEL,
          timeoutMs: config.AI_MODERATION_TIMEOUT_MS,
        })
      : undefined;

  const imageReviewRepo = createImageReviewRepository(db);

  const imageModerator = createLayeredImageModerator({
    isBlocked: (hash) => imageReviewRepo.isBlocked(hash),
    ai: visionAi,
    fallback: config.IMAGE_FALLBACK,
  });

  logger.info("moderation_configured", {
    textAi: ai !== undefined,
    imageAi: visionAi !== undefined,
    imageFallback: config.IMAGE_FALLBACK,
  });

  if (config.IMAGE_FALLBACK === "approve" && !visionAi) {
    logger.warn("images_unverified", {
      message:
        "Images are approved without any check. Do not use this in production.",
    });
  }

  const auctions = createAuctionsService(createAuctionsRepository(db), {
    moderator: createLayeredModerator(
      createRuleBasedModerator(rulesProvider),
      ai,
    ),
    imageModerator,
    notifier,
    auditor,
  });

  const moderationTerms = createTermsService(termsRepo, {
    provider: rulesProvider,
    auditor,
  });

  const imageReview = createImageReviewService(imageReviewRepo, {
    notifier,
    auditor,
  });

  const endingSoon = createEndingSoonJob(db, notifier);

  const categories = createCategoriesService(createCategoriesRepository(db));

  const bidding = createBiddingService(createBiddingRepository(db), {
    notifier,
  });

  const settlementsRepo = createSettlementsRepository(db);
  const gateway = createSimulatedGateway(settlementsRepo);

  const settlements = createSettlementsService(settlementsRepo, {
    gateway,
    deadlineHours: config.PAYMENT_DEADLINE_HOURS,
    policy: {
      fineMin: config.FINE_MIN_TOMAN,
      fineMax: config.FINE_MAX_TOMAN,
      reopenMinutes: config.REOPEN_MINUTES,
      maxReopens: config.MAX_REOPENS,
      retentionHours: config.RETENTION_HOURS,
    },
    notifier,
  });

  const penalties = createPenaltiesService(createPenaltiesRepository(db), {
    gateway,
    notifier,
    auditor,
  });

  const app = createApp({
    config,
    logger,
    checkDb,

    authRateLimit:
      process.env.E2E_TEST_MODE === "true"
        ? { windowMs: 60_000, limit: 100_000 }
        : undefined,

    identity,
    auctions,
    bidding,
    settlements,
    penalties,
    categories,
    tickets,
    favorites: createFavoritesService(createFavoritesRepository(db)),
    notifications: createNotificationsService(notificationsRepo),
    users: createUsersService(createUsersRepository(db), { auditor }),
    rbac: createRbacService(createRbacRepository(db), { auditor }),
    dashboard: createDashboardService(createDashboardRepository(db)),
    audit: createAuditService(auditRepo),
    moderationTerms,
    imageReview,
  });

  const server = app.listen(config.PORT, () => {
    logger.info("server_started", { port: config.PORT });
  });

  const runSweep = (): void => {
    Promise.all([settlements.sweep(), endingSoon.run()])
      .then(([result, notified]) => {
        const summary = { ...result, notified };

        if (Object.values(summary).some((count) => count > 0)) {
          logger.info("maintenance_sweep", summary);
        }
      })
      .catch((error: unknown) => {
        logger.warn("maintenance_sweep_failed", {
          message: error instanceof Error ? error.message : "unknown",
        });
      });
  };

  runSweep();

  const sweepTimer = setInterval(runSweep, 60_000);

  server.on("error", (error) => {
    logger.error("server_error", { message: error.message });
    process.exit(1);
  });

  const shutdown = (signal: string): void => {
    clearInterval(sweepTimer);

    logger.info("server_stopping", { signal });

    server.close(() => {
      void db.destroy().finally(() => process.exit(0));
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
};

start();
