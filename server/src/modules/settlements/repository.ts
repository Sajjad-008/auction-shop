import { sql } from "kysely";
import type { Kysely, Selectable } from "kysely";
import type {
  Database,
  GatewayOutcome,
  PaymentStatus,
  SettlementsTable,
} from "../../db/types.js";
import type { SimulatedGatewayStore } from "./gateway.js";

export type SettlementRecord = Selectable<SettlementsTable> & {
  auction_title: string;
};

export interface PaymentRecord {
  id: number;
  settlement_id: number;
  gateway: string;
  gateway_reference: string;
  amount: number;
  status: PaymentStatus;
  winner_id: number;
  auction_title: string;
}

export interface AddressRecord {
  recipientName: string;
  phone: string;
  postalCode: string;
  address: string;
}

export type CompletionResult =
  | "paid"
  | "failed"
  | "late"
  | "duplicate"
  | "already_succeeded"
  | "already_failed"
  | "unknown";

export interface SettlementsRepository extends SimulatedGatewayStore {
  ensureSettlements(now: Date, deadlineHours: number): Promise<number>;
  markDefaulted(now: Date): Promise<number>;
  listForWinner(userId: number): Promise<SettlementRecord[]>;
  listForSeller(sellerId: number): Promise<SettlementRecord[]>;
  findById(id: number): Promise<SettlementRecord | undefined>;
  saveAddress(id: number, address: AddressRecord): Promise<boolean>;
  insertPayment(input: {
    settlementId: number;
    gateway: string;
    gatewayReference: string;
    amount: number;
  }): Promise<void>;
  findPayment(reference: string): Promise<PaymentRecord | undefined>;
  completePayment(
    reference: string,
    verified: "succeeded" | "failed",
    now: Date,
  ): Promise<CompletionResult>;
  markShipped(id: number, sellerId: number, now: Date): Promise<boolean>;
  markCompleted(id: number, winnerId: number, now: Date): Promise<boolean>;
}

export const createSettlementsRepository = (
  db: Kysely<Database>,
): SettlementsRepository => {
  const base = () =>
    db
      .selectFrom("settlements as s")
      .innerJoin("auctions as a", "a.id", "s.auction_id")
      .selectAll("s")
      .select("a.title as auction_title");

  return {
    async ensureSettlements(now, deadlineHours) {
      const result = await sql`
        insert into settlements (auction_id, seller_id, winner_id, amount, status, due_at)
        select a.id, a.seller_id, a.highest_bidder_id, a.highest_bid, 'awaiting_payment',
               a.end_at + make_interval(hours => ${deadlineHours}::int)
        from auctions a
        where a.status = 'running'
          and a.end_at <= ${now}
          and a.highest_bidder_id is not null
          and a.bid_count > 0
        on conflict (auction_id) do nothing
      `.execute(db);
      return Number(result.numAffectedRows ?? 0);
    },

    async markDefaulted(now) {
      const result = await db
        .updateTable("settlements")
        .set({ status: "defaulted" })
        .where("status", "=", "awaiting_payment")
        .where("due_at", "<=", now)
        .executeTakeFirst();
      return Number(result.numUpdatedRows);
    },

    listForWinner: (userId) =>
      base()
        .where("s.winner_id", "=", userId)
        .orderBy("s.id", "desc")
        .execute(),

    listForSeller: (sellerId) =>
      base()
        .where("s.seller_id", "=", sellerId)
        .orderBy("s.id", "desc")
        .execute(),

    findById: (id) => base().where("s.id", "=", id).executeTakeFirst(),

    async saveAddress(id, address) {
      const result = await db
        .updateTable("settlements")
        .set({
          recipient_name: address.recipientName,
          phone: address.phone,
          postal_code: address.postalCode,
          address: address.address,
        })
        .where("id", "=", id)
        .where("status", "=", "awaiting_payment")
        .executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },

    async insertPayment({ settlementId, gateway, gatewayReference, amount }) {
      await db
        .insertInto("payments")
        .values({
          settlement_id: settlementId,
          gateway,
          gateway_reference: gatewayReference,
          amount,
        })
        .execute();
    },

    findPayment: (reference) =>
      db
        .selectFrom("payments as p")
        .innerJoin("settlements as s", "s.id", "p.settlement_id")
        .innerJoin("auctions as a", "a.id", "s.auction_id")
        .select([
          "p.id",
          "p.settlement_id",
          "p.gateway",
          "p.gateway_reference",
          "p.amount",
          "p.status",
          "s.winner_id",
          "a.title as auction_title",
        ])
        .where("p.gateway_reference", "=", reference)
        .executeTakeFirst(),

    async getGatewayState(reference) {
      const row = await db
        .selectFrom("payments")
        .select(["gateway_outcome", "amount"])
        .where("gateway_reference", "=", reference)
        .executeTakeFirst();
      return row
        ? { outcome: row.gateway_outcome, amount: row.amount }
        : undefined;
    },

    async setGatewayOutcome(reference, outcome: GatewayOutcome) {
      await db
        .updateTable("payments")
        .set({ gateway_outcome: outcome })
        .where("gateway_reference", "=", reference)
        .execute();
    },

    completePayment: (reference, verified, now) =>
      db.transaction().execute(async (trx): Promise<CompletionResult> => {
        const payment = await trx
          .selectFrom("payments")
          .selectAll()
          .where("gateway_reference", "=", reference)
          .forUpdate()
          .executeTakeFirst();

        if (!payment) return "unknown";
        if (payment.status === "succeeded") return "already_succeeded";
        if (payment.status === "failed") return "already_failed";

        const close = (status: PaymentStatus) =>
          trx
            .updateTable("payments")
            .set({ status, updated_at: now })
            .where("id", "=", payment.id)
            .execute();

        if (verified === "failed") {
          await close("failed");
          return "failed";
        }

        const settlement = await trx
          .selectFrom("settlements")
          .select(["id", "status", "due_at"])
          .where("id", "=", payment.settlement_id)
          .forUpdate()
          .executeTakeFirstOrThrow();

        if (["paid", "shipped", "completed"].includes(settlement.status)) {
          await close("failed");
          return "duplicate";
        }
        if (
          settlement.status !== "awaiting_payment" ||
          settlement.due_at.getTime() <= now.getTime()
        ) {
          await close("failed");
          return "late";
        }

        await close("succeeded");
        await trx
          .updateTable("settlements")
          .set({ status: "paid", paid_at: now })
          .where("id", "=", settlement.id)
          .execute();
        return "paid";
      }),

    async markShipped(id, sellerId, now) {
      const result = await db
        .updateTable("settlements")
        .set({ status: "shipped", shipped_at: now })
        .where("id", "=", id)
        .where("seller_id", "=", sellerId)
        .where("status", "=", "paid")
        .executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },

    async markCompleted(id, winnerId, now) {
      const result = await db
        .updateTable("settlements")
        .set({ status: "completed", completed_at: now })
        .where("id", "=", id)
        .where("winner_id", "=", winnerId)
        .where("status", "=", "shipped")
        .executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },
  };
};
