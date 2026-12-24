import { createHash, randomBytes } from "node:crypto";
import type { UserRow } from "../../db/types.js";
import { AppError, messages } from "../../errors.js";
import { primaryRole } from "./access.js";
import {
  DEFAULT_SCRYPT_PARAMS,
  hashPassword,
  verifyPassword,
} from "./password.js";
import type { ScryptParams } from "./password.js";
import type { AccessInfo, IdentityRepository } from "./repository.js";

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: string;
  roles: string[];
  permissions: string[];
}

export interface IdentityOptions {
  passwordParams?: ScryptParams;
  sessionTtlMs?: number;
  now?: () => Date;
}

const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const toPublic = (user: UserRow, access: AccessInfo): PublicUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: primaryRole(access.roles),
  roles: access.roles,
  permissions: access.permissions,
});

// فقط هش توکن ذخیره می‌شود؛ با لو رفتن دیتابیس، توکن‌ها قابل‌استفاده نیستند
const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code: unknown }).code === "23505";

export const createIdentityService = (
  repo: IdentityRepository,
  options: IdentityOptions = {},
) => {
  const params = options.passwordParams ?? DEFAULT_SCRYPT_PARAMS;
  const ttlMs = options.sessionTtlMs ?? DEFAULT_TTL_MS;
  const now = options.now ?? (() => new Date());

  // برای یکسان کردن زمان پاسخ وقتی ایمیل وجود ندارد
  let dummyHash: Promise<string> | undefined;
  const getDummyHash = (): Promise<string> =>
    (dummyHash ??= hashPassword("dummy-password-for-timing", params));

  const startSession = async (userId: number): Promise<string> => {
    const token = randomBytes(32).toString("base64url");
    await repo.insertSession({
      id: hashToken(token),
      userId,
      expiresAt: new Date(now().getTime() + ttlMs),
    });
    return token;
  };

  return {
    ttlMs,

    async register(input: {
      name: string;
      email: string;
      password: string;
      role: "buyer" | "seller";
    }): Promise<{ user: PublicUser; token: string }> {
      const passwordHash = await hashPassword(input.password, params);
      let user: UserRow;
      try {
        user = await repo.insertUser({
          name: input.name,
          email: input.email,
          passwordHash,
          role: input.role,
        });
      } catch (error) {
        if (isUniqueViolation(error))
          throw new AppError(409, "EMAIL_TAKEN", messages.emailTaken);
        throw error;
      }
      // نقش ثبت‌نام را تریگر دیتابیس در user_roles می‌گذارد
      return {
        user: toPublic(user, await repo.loadAccess(user.id)),
        token: await startSession(user.id),
      };
    },

    async login(input: {
      email: string;
      password: string;
    }): Promise<{ user: PublicUser; token: string }> {
      const user = await repo.findUserByEmail(input.email);

      let valid = false;
      if (user) {
        valid = await verifyPassword(input.password, user.password_hash);
      } else {
        await verifyPassword(input.password, await getDummyHash());
      }

      if (!user || !valid) {
        throw new AppError(
          401,
          "INVALID_CREDENTIALS",
          messages.invalidCredentials,
        );
      }
      if (user.status === "suspended") {
        throw new AppError(403, "ACCOUNT_SUSPENDED", messages.suspended);
      }
      return {
        user: toPublic(user, await repo.loadAccess(user.id)),
        token: await startSession(user.id),
      };
    },

    async logout(token: string | undefined): Promise<void> {
      if (token) await repo.deleteSession(hashToken(token));
    },

    async authenticate(
      token: string | undefined,
    ): Promise<PublicUser | undefined> {
      if (!token) return undefined;

      const sessionId = hashToken(token);
      const session = await repo.findSession(sessionId);
      if (!session) return undefined;

      if (session.expiresAt.getTime() <= now().getTime()) {
        await repo.deleteSession(sessionId);
        return undefined;
      }

      const user = await repo.findUserById(session.userId);
      if (!user) return undefined;
      if (user.status === "suspended") {
        throw new AppError(403, "ACCOUNT_SUSPENDED", messages.suspended);
      }
      // مجوزها در هر درخواست از دیتابیس خوانده می‌شوند، پس تغییر نقش فوراً اثر می‌کند
      return toPublic(user, await repo.loadAccess(user.id));
    },
  };
};

export type IdentityService = ReturnType<typeof createIdentityService>;
