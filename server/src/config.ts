import { z } from "zod";
import { process } from "zod/v4/core";

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CLIENT_ORIGIN: z.string().url(),
  DATABASE_URL: z.string().min(1),
  LOG_LEVEL: z
    .enum(["debug", "info", "warn", "error", "silent"])
    .default("info"),
});

export type Config = z.infer<typeof schema>;

export class ConfigError extends Error {
  constructor(variables: string[]) {
    super(`Invalid or missing environment variables: ${variables.join(", ")}`);
    this.name = "ConfigError";
  }
}

// فقط نام متغیرها گزارش می‌شود؛ مقدارها هرگز چاپ نمی‌شوند
const fail = (error: z.ZodError): never => {
  const names = [
    ...new Set(error.issues.map((issue) => String(issue.path[0] ?? "unknown"))),
  ];
  throw new ConfigError(names);
};

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): Config => {
  const result = schema.safeParse(env);
  return result.success ? result.data : fail(result.error);
};

const databaseSchema = schema.pick({ DATABASE_URL: true });

export const loadDatabaseConfig = (env: NodeJS.ProcessEnv = process.env) => {
  const result = databaseSchema.safeParse(env);
  return result.success ? result.data : fail(result.error);
};
