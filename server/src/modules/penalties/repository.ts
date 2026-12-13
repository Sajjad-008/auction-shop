import type { Kysely } from "kysely";
import type { Database, PenaltyStatus } from "../../db/types.js";

export interface PenaltyRecord {
  id: number;
  user_id: number;
  auction_id: number;
  amount: number;
  rate_percent: number;
  status: PenaltyStatus;
  created_at: Date;
  paid_at: Date | null;
  waive_reason: string | null;
  auction_title: string;
  user_name: string;
  user_email: string;
}

export interface SuspendedUserRecord {
  id: number;
  name: string;
  email: string;
}

export interface PenaltiesRepository {
  listForUser(userId: number): Promise<PenaltyRecord[]>;
  listAll(): Promise<PenaltyRecord[]>;
  findById(id: number): Promise<PenaltyRecord | undefined>;
  insertPayment(input: {
    penaltyId: number;
    gateway: string;
    gatewayReference: string;
    amount: number;
  }): Promise<void>;
  waive(
    id: number,
    adminId: number,
    reason: string,
    now: Date,
  ): Promise<boolean>;
  listSuspended(): Promise<SuspendedUserRecord[]>;
  reactivate(userId: number): Promise<boolean>;
}

export const createPenaltiesRepository = (
  db: Kysely<Database>,
): PenaltiesRepository => {
  const base = () =>
    db
      .selectFrom("penalties as f")
      .innerJoin("auctions as a", "a.id", "f.auction_id")
      .innerJoin("users as u", "u.id", "f.user_id")
      .select([
        "f.id",
        "f.user_id",
        "f.auction_id",
        "f.amount",
        "f.rate_percent",
        "f.status",
        "f.created_at",
        "f.paid_at",
        "f.waive_reason",
        "a.title as auction_title",
        "u.name as user_name",
        "u.email as user_email",
      ]);

  return {
    listForUser: (userId) =>
      base().where("f.user_id", "=", userId).orderBy("f.id", "desc").execute(),

    listAll: () => base().orderBy("f.id", "desc").execute(),

    findById: (id) => base().where("f.id", "=", id).executeTakeFirst(),

    async insertPayment({ penaltyId, gateway, gatewayReference, amount }) {
      await db
        .insertInto("payments")
        .values({
          penalty_id: penaltyId,
          gateway,
          gateway_reference: gatewayReference,
          amount,
        })
        .execute();
    },

    async waive(id, adminId, reason, now) {
      const result = await db
        .updateTable("penalties")
        .set({
          status: "waived",
          waived_by: adminId,
          waived_at: now,
          waive_reason: reason,
        })
        .where("id", "=", id)
        .where("status", "=", "unpaid")
        .executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },

    listSuspended: () =>
      db
        .selectFrom("users")
        .select(["id", "name", "email"])
        .where("status", "=", "suspended")
        .orderBy("id")
        .execute(),

    async reactivate(userId) {
      const result = await db
        .updateTable("users")
        .set({ status: "active" })
        .where("id", "=", userId)
        .where("status", "=", "suspended")
        .executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },
  };
};
