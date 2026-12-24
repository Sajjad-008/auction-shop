import type { MigrationRecord } from "../migrator.js";

import * as createUsers from "./20261208_001_create_users.js";
import * as createSessions from "./20261208_002_create_sessions.js";
import * as createCategories from "./20261210_003_create_categories.js";
import * as createAuctions from "./20261210_004_create_auctions.js";
import * as createBids from "./20261210_005_create_bids.js";
import * as createIdempotencyKeys from "./20261212_006_create_idempotency_keys.js";
import * as createSettlements from "./20261215_007_create_settlements.js";
import * as penaltiesReopenRetention from "./20261218_008_penalties_reopen_retention.js";
import * as categoryTree from "./20261225_009_category_tree.js";
import * as supportTickets from "./20261226_010_support_tickets.js";
import * as multipleAuctionImages from "./20261226_011_multiple_auction_images.js";
import * as favoritesAndNotifications from "./20261226_012_favorites_and_notifications.js";
import * as auditLog from "./20261227_013_audit_log.js";
import * as imageReviewTermsEditing from "./20261227_014_image_review_terms_editing.js";
import * as rbac from "./20261228_015_rbac.js";

export const migrations: MigrationRecord = {
  "20261208_001_create_users": createUsers,
  "20261208_002_create_sessions": createSessions,
  "20261210_003_create_categories": createCategories,
  "20261210_004_create_auctions": createAuctions,
  "20261210_005_create_bids": createBids,
  "20261212_006_create_idempotency_keys": createIdempotencyKeys,
  "20261215_007_create_settlements": createSettlements,
  "20261218_008_penalties_reopen_retention": penaltiesReopenRetention,
  "20261225_009_category_tree": categoryTree,
  "20261226_010_support_tickets": supportTickets,
  "20261226_011_multiple_auction_images": multipleAuctionImages,
  "20261226_012_favorites_and_notifications": favoritesAndNotifications,
  "20261227_013_audit_log": auditLog,
  "20261227_014_image_review_terms_editing": imageReviewTermsEditing,
  "20261228_015_rbac": rbac,
};
