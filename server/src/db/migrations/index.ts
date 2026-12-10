import type { MigrationRecord } from "../migrator.js";
import * as createUsers from "./20261208_001_create_users.js";
import * as createSessions from "./20261208_002_create_sessions.js";

export const migrations: MigrationRecord = {
  "20261208_001_create_users": createUsers,
  "20261208_002_create_sessions": createSessions,
};
