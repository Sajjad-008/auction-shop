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
import { createRuleBasedModerator } from "./modules/moderation/moderator.js";
import { createBiddingRepository } from "./modules/bidding/repository.js";
import { createBiddingService } from "./modules/bidding/service.js";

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
  const auctions = createAuctionsService(createAuctionsRepository(db), {
    moderator: createRuleBasedModerator(),
  });

  const bidding = createBiddingService(createBiddingRepository(db));
  const app = createApp({
    config,
    logger,
    checkDb,
    identity,
    auctions,
    bidding,
  });

  const server = app.listen(config.PORT, () => {
    logger.info("server_started", { port: config.PORT });
  });

  server.on("error", (error) => {
    logger.error("server_error", { message: error.message });
    process.exit(1);
  });

  const shutdown = (signal: string): void => {
    logger.info("server_stopping", { signal });
    server.close(() => {
      void db.destroy().finally(() => process.exit(0));
    });
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
};

start();
