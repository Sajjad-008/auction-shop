import { sql } from "kysely";
import request from "supertest";
import type { Test } from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb } from "../../db/connection.js";
import type { Role } from "../../db/types.js";
import { migrations } from "../../db/migrations/index.js";
import { createMigrator } from "../../db/migrator.js";
import { buildFullApp, cheapScrypt } from "../../test/fullApp.js";
import { hashPassword } from "../identity/password.js";
import { ROLE_DEFAULTS } from "./catalog.js";

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.warn(
    "TEST_DATABASE_URL is not set: the access matrix tests are skipped.",
  );
}

type Agent = ReturnType<typeof request.agent>;
type Method = "get" | "post" | "put" | "patch" | "delete";

interface Endpoint {
  method: Method;
  path: string;
  // مجوز لازم؛ '*' یعنی هر کاربر واردشده
  permission: string | string[];
  body?: object;
  raw?: boolean;
}

const ROLES: Role[] = ["buyer", "seller", "support", "moderator", "admin"];
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(16),
]);

const endpoints: Endpoint[] = [
  { method: "get", path: "/api/v1/auth/me", permission: "*" },
  { method: "get", path: "/api/v1/me/notifications", permission: "*" },
  { method: "post", path: "/api/v1/auctions", permission: "auctions.create" },
  {
    method: "get",
    path: "/api/v1/seller/auctions",
    permission: "auctions.view_own",
  },
  {
    method: "put",
    path: "/api/v1/auctions/999999",
    permission: "auctions.update_own",
  },
  {
    method: "delete",
    path: "/api/v1/auctions/999999",
    permission: "auctions.delete_own",
  },
  {
    method: "post",
    path: "/api/v1/auctions/999999/images",
    permission: "auctions.update_own",
    raw: true,
  },
  {
    method: "delete",
    path: "/api/v1/auctions/999999/images/1",
    permission: "auctions.update_own",
  },
  { method: "get", path: "/api/v1/me/bids", permission: "bids.view_own" },
  {
    method: "post",
    path: "/api/v1/auctions/999999/bids",
    permission: "bids.place",
  },
  {
    method: "get",
    path: "/api/v1/me/favorites",
    permission: "favorites.manage",
  },
  {
    method: "get",
    path: "/api/v1/me/settlements",
    permission: "purchases.manage",
  },
  {
    method: "get",
    path: "/api/v1/seller/settlements",
    permission: "sales.manage",
  },
  {
    method: "post",
    path: "/api/v1/settlements/999999/ship",
    permission: "sales.manage",
  },
  {
    method: "post",
    path: "/api/v1/settlements/999999/confirm",
    permission: "purchases.manage",
  },
  {
    method: "get",
    path: "/api/v1/payments/no-such-payment-ref",
    permission: ["purchases.manage", "penalties.pay_own"],
  },
  {
    method: "get",
    path: "/api/v1/me/penalties",
    permission: "penalties.view_own",
  },
  {
    method: "post",
    path: "/api/v1/penalties/999999/pay",
    permission: "penalties.pay_own",
  },
  { method: "get", path: "/api/v1/tickets", permission: "tickets.view_own" },
  { method: "post", path: "/api/v1/tickets", permission: "tickets.create" },
  {
    method: "get",
    path: "/api/v1/tickets/999999",
    permission: ["tickets.view_own", "tickets.answer"],
  },
  {
    method: "get",
    path: "/api/v1/support/tickets",
    permission: "tickets.answer",
  },
  {
    method: "get",
    path: "/api/v1/admin/auctions/pending",
    permission: "auctions.review",
  },
  {
    method: "post",
    path: "/api/v1/admin/auctions/999999/decision",
    permission: "auctions.review",
  },
  {
    method: "post",
    path: "/api/v1/admin/auctions/999999/remove",
    permission: "auctions.remove",
  },
  { method: "get", path: "/api/v1/admin/images", permission: "images.review" },
  {
    method: "get",
    path: "/api/v1/admin/moderation/terms",
    permission: "terms.manage",
  },
  { method: "get", path: "/api/v1/admin/users", permission: "users.view" },
  {
    method: "post",
    path: "/api/v1/admin/users/999999/suspend",
    permission: "users.suspend",
  },
  {
    method: "post",
    path: "/api/v1/admin/users/999999/reactivate",
    permission: "users.activate",
  },
  {
    method: "get",
    path: "/api/v1/admin/permissions",
    permission: "roles.view",
  },
  { method: "get", path: "/api/v1/admin/roles", permission: "roles.view" },
  { method: "post", path: "/api/v1/admin/roles", permission: "roles.create" },
  {
    method: "patch",
    path: "/api/v1/admin/roles/999999",
    permission: "roles.update",
  },
  {
    method: "delete",
    path: "/api/v1/admin/roles/999999",
    permission: "roles.delete",
  },
  {
    method: "post",
    path: "/api/v1/admin/users/999999/roles/999999",
    permission: "roles.assign",
  },
  {
    method: "delete",
    path: "/api/v1/admin/users/999999/roles/999999",
    permission: "roles.assign",
  },
  {
    method: "get",
    path: "/api/v1/admin/penalties",
    permission: "penalties.view_all",
  },
  {
    method: "post",
    path: "/api/v1/admin/penalties/999999/waive",
    permission: "penalties.waive",
  },
  {
    method: "get",
    path: "/api/v1/admin/categories",
    permission: "categories.manage",
  },
  { method: "get", path: "/api/v1/admin/audit", permission: "audit.view" },
  { method: "get", path: "/api/v1/admin/stats", permission: "dashboard.view" },
  {
    method: "get",
    path: "/api/v1/admin/orders",
    permission: "orders.view_all",
  },
  {
    method: "get",
    path: "/api/v1/seller/stats",
    permission: "auctions.view_own",
  },
  { method: "get", path: "/api/v1/me/stats", permission: "bids.view_own" },
];

const isAllowed = (role: Role, permission: Endpoint["permission"]): boolean => {
  if (permission === "*") return true;
  const needed = Array.isArray(permission) ? permission : [permission];
  return needed.some((p) => ROLE_DEFAULTS[role].permissions.includes(p));
};

const send = (agent: Agent, e: Endpoint): Test => {
  const req = (agent[e.method] as (path: string) => Test).call(agent, e.path);
  if (e.raw) return req.set("Content-Type", "image/png").send(PNG);
  return e.method === "get" || e.method === "delete"
    ? req
    : req.send(e.body ?? {});
};

describe.skipIf(!url)("access matrix on the real API", () => {
  let db: ReturnType<typeof createDb>;
  let guest: Agent;
  const agents = {} as Record<Role, Agent>;

  beforeAll(async () => {
    db = createDb(url!);
    const { error } = await createMigrator(db, migrations).migrateToLatest();
    if (error) throw error;
    await sql`truncate table users restart identity cascade`.execute(db);

    const { app } = buildFullApp(db, url!);
    guest = request.agent(app);
    for (const role of ROLES) {
      const email = `${role}@matrix.test`;
      await db
        .insertInto("users")
        .values({
          name: `کاربر ${role}`,
          email,
          password_hash: await hashPassword("password-123", cheapScrypt),
          role,
        })
        .execute();
      agents[role] = request.agent(app);
      const res = await agents[role]
        .post("/api/v1/auth/login")
        .send({ email, password: "password-123" });
      expect(res.status).toBe(200);
    }
  });

  afterAll(async () => {
    await db.destroy();
  });

  for (const endpoint of endpoints) {
    it(`${endpoint.method.toUpperCase()} ${endpoint.path} follows the permission ${String(endpoint.permission)}`, async () => {
      const unauthenticated = await send(guest, endpoint);
      expect(unauthenticated.status, "guest").toBe(401);

      for (const role of ROLES) {
        const res = await send(agents[role], endpoint);
        if (isAllowed(role, endpoint.permission)) {
          expect(res.status, `${role} must be allowed`).not.toBe(403);
          expect(res.status, `${role} must be authenticated`).not.toBe(401);
        } else {
          expect(res.status, `${role} must be refused`).toBe(403);
        }
      }
    });
  }
});
