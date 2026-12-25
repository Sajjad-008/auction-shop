import type { Kysely } from "kysely";
import { createApp } from "../app.js";
import { loadConfig } from "../config.js";
import { pingDb } from "../db/connection.js";
import type { Database } from "../db/types.js";
import { createLogger } from "../logger.js";
import { createAuditor } from "../modules/audit/auditor.js";
import { createAuditRepository } from "../modules/audit/repository.js";
import { createAuditService } from "../modules/audit/service.js";
import { createAuctionsRepository } from "../modules/auctions/repository.js";
import { createAuctionsService } from "../modules/auctions/service.js";
import { createBiddingRepository } from "../modules/bidding/repository.js";
import { createBiddingService } from "../modules/bidding/service.js";
import { createCategoriesRepository } from "../modules/categories/repository.js";
import { createCategoriesService } from "../modules/categories/service.js";
import { createDashboardRepository } from "../modules/dashboard/repository.js";
import { createDashboardService } from "../modules/dashboard/service.js";
import { createFavoritesRepository } from "../modules/favorites/repository.js";
import { createFavoritesService } from "../modules/favorites/service.js";
import { createIdentityRepository } from "../modules/identity/repository.js";
import { createIdentityService } from "../modules/identity/service.js";
import { createImageReviewRepository } from "../modules/imagereview/repository.js";
import { createImageReviewService } from "../modules/imagereview/service.js";
import { approveAllImages } from "../modules/moderation/imageModerator.js";
import { createRuleBasedModerator } from "../modules/moderation/moderator.js";
import { createCachedRulesProvider } from "../modules/moderation/rulesProvider.js";
import { createTermsRepository } from "../modules/moderation/termsRepository.js";
import { createTermsService } from "../modules/moderation/termsService.js";
import { createNotifier } from "../modules/notifications/notifier.js";
import { createNotificationsRepository } from "../modules/notifications/repository.js";
import { createNotificationsService } from "../modules/notifications/service.js";
import { createPenaltiesRepository } from "../modules/penalties/repository.js";
import { createPenaltiesService } from "../modules/penalties/service.js";
import { createRbacRepository } from "../modules/rbac/repository.js";
import { createRbacService } from "../modules/rbac/service.js";
import { createSimulatedGateway } from "../modules/settlements/gateway.js";
import { createSettlementsRepository } from "../modules/settlements/repository.js";
import { createSettlementsService } from "../modules/settlements/service.js";
import { createTicketsRepository } from "../modules/tickets/repository.js";
import { createTicketsService } from "../modules/tickets/service.js";
import { createUsersRepository } from "../modules/users/repository.js";
import { createUsersService } from "../modules/users/service.js";

export const cheapScrypt = { N: 1024, r: 8, p: 1 };

// برنامه‌ی کامل با همه‌ی ماژول‌ها، برای تست‌هایی که باید کل API را ببینند
export const buildFullApp = (db: Kysely<Database>, databaseUrl: string) => {
  const config = loadConfig({
    CLIENT_ORIGIN: "http://localhost:5173",
    DATABASE_URL: databaseUrl,
    LOG_LEVEL: "silent",
  });

  const notifier = createNotifier(createNotificationsRepository(db));
  const auditRepo = createAuditRepository(db);
  const auditor = createAuditor(auditRepo);
  const termsRepo = createTermsRepository(db);
  const provider = createCachedRulesProvider(termsRepo, 0);
  const settlementsRepo = createSettlementsRepository(db);
  const gateway = createSimulatedGateway(settlementsRepo);

  const app = createApp({
    config,
    logger: createLogger("silent"),
    checkDb: () => pingDb(db),
    identity: createIdentityService(createIdentityRepository(db), {
      passwordParams: cheapScrypt,
    }),
    auctions: createAuctionsService(createAuctionsRepository(db), {
      moderator: createRuleBasedModerator(provider),
      imageModerator: approveAllImages,
      notifier,
      auditor,
    }),
    bidding: createBiddingService(createBiddingRepository(db), { notifier }),
    settlements: createSettlementsService(settlementsRepo, {
      gateway,
      deadlineHours: 48,
      notifier,
    }),
    penalties: createPenaltiesService(createPenaltiesRepository(db), {
      gateway,
      notifier,
      auditor,
    }),
    categories: createCategoriesService(createCategoriesRepository(db)),
    tickets: createTicketsService(createTicketsRepository(db), { notifier }),
    favorites: createFavoritesService(createFavoritesRepository(db)),
    notifications: createNotificationsService(
      createNotificationsRepository(db),
    ),
    users: createUsersService(createUsersRepository(db), { auditor }),
    audit: createAuditService(auditRepo),
    moderationTerms: createTermsService(termsRepo, { provider, auditor }),
    imageReview: createImageReviewService(createImageReviewRepository(db), {
      notifier,
      auditor,
    }),
    rbac: createRbacService(createRbacRepository(db), { auditor }),
    dashboard: createDashboardService(createDashboardRepository(db)),
    authRateLimit: { windowMs: 60_000, limit: 100_000 },
    bidRateLimit: { windowMs: 60_000, limit: 100_000 },
  });

  return { app, config };
};
