import { z } from "zod";

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CLIENT_ORIGIN: z.string().url(),
  COOKIE_SECURE: z.enum(["true", "false"]).optional(),
  DATABASE_URL: z.string().min(1),
  LOG_LEVEL: z
    .enum(["debug", "info", "warn", "error", "silent"])
    .default("info"),

  PAYMENT_DEADLINE_HOURS: z.coerce.number().int().min(1).max(720).default(48),

  FINE_MIN_TOMAN: z.coerce.number().int().min(1).default(100_000),
  FINE_MAX_TOMAN: z.coerce.number().int().min(1).default(10_000_000),
  REOPEN_MINUTES: z.coerce.number().int().min(1).max(10_080).default(1440),
  MAX_REOPENS: z.coerce.number().int().min(0).max(10).default(2),
  RETENTION_HOURS: z.coerce.number().int().min(1).max(8760).default(72),
  AI_MODERATION_URL: z.string().url().optional(),
  AI_MODERATION_KEY: z.string().min(1).optional(),
  AI_MODERATION_MODEL: z.string().min(1).optional(),
  AI_MODERATION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(500)
    .max(30_000)
    .default(5000),
  IMAGE_FALLBACK: z.enum(["review", "approve"]).default("review"),
  AI_VISION_MODEL: z.string().min(1).optional(),
});

export type Config = z.infer<typeof schema>;

export class ConfigError extends Error {
  constructor(variables: string[]) {
    super(`Invalid or missing environment variables: ${variables.join(", ")}`);
    this.name = "ConfigError";
  }
}

const fail = (error: z.ZodError): never => {
  const names = [
    ...new Set(error.issues.map((issue) => String(issue.path[0] ?? "unknown"))),
  ];
  throw new ConfigError(names);
};

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): Config => {
  const result = schema.safeParse(env);

  if (!result.success) return fail(result.error);

  if (result.data.FINE_MIN_TOMAN > result.data.FINE_MAX_TOMAN) {
    throw new ConfigError(["FINE_MIN_TOMAN", "FINE_MAX_TOMAN"]);
  }

  return result.data;
};

const databaseSchema = schema.pick({ DATABASE_URL: true });

export const loadDatabaseConfig = (env: NodeJS.ProcessEnv = process.env) => {
  const result = databaseSchema.safeParse(env);
  return result.success ? result.data : fail(result.error);
};
