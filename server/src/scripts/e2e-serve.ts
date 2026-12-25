import dotenv from "dotenv";
import { requireTestDatabase } from "./testDb.js";

dotenv.config({ quiet: true });

process.env.DATABASE_URL = requireTestDatabase(process.env.TEST_DATABASE_URL);
process.env.COOKIE_SECURE = "false";
process.env.IMAGE_FALLBACK = "review";
process.env.LOG_LEVEL = "warn";
process.env.CLIENT_ORIGIN = "http://localhost:5173";

await import("../server.js");
