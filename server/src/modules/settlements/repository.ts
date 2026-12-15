import { sql } from "kysely";
import type { Kysely, Selectable } from "kysely";
import type {
  Database,
  GatewayOutcome,
  PaymentStatus,
  SettlementsTable,
} from "../../db/types.js";
import { computeFine } from "../penalties/fine.js";
import type { SimulatedGatewayStore } from "./gateway.js";

export type SettlementRecord = Selectable<SettlementsTable> & {
  auction_title: string;
};

export interface CreatedSettlement {
  id: number;
  auction_id: number;
  seller_id: number;
  winner_id: number;
  amount: number;
  title: string;
}

export interface OverdueEvent {
  settlementId: number;
  auctionId: number;
  title: string;
  winnerId: number;
  sellerId: number;
  fineAmount: number;
  reopened: boolean;
}

export interface PaymentRecord {
  id: number;
  kind: "settlement" | "penalty";
  settlement_id: number | null;
  penalty_id: number | null;
  gateway: string;
  gateway_reference: string;
  amount: number;
  status: PaymentStatus;
  payer_id: number;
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
  | "penalty_closed"
  | "already_succeeded"
  | "already_failed"
  | "unknown";

export interface OverduePolicy {
  fineMin: number;
  fineMax: number;
  reopenMinutes: number;
  maxReopens: number;
}

export interface SettlementsRepository extends SimulatedGatewayStore {
  ensureSettlements(
    now: Date,
    deadlineHours: number,
  ): Promise<CreatedSettlement[]>;
  processOverdue(
    now: Date,
    policy: OverduePolicy,
  ): Promise<{ defaulted: number; reopened: number; events: OverdueEvent[] }>;
  applyRetention(
    now: Date,
    retentionHours: number,
  ): Promise<{ hidden: number; purged: number }>;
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
      // فقط سفارش‌های تازه‌ساخته‌شده برگردانده می‌شوند، تا اعلان فقط یک‌بار برود
      const result = await sql<CreatedSettlement>`
        with inserted as (
          insert into settlements (auction_id, seller_id, winner_id, amount, status, due_at, round)
          select a.id, a.seller_id, a.highest_bidder_id, a.highest_bid, 'awaiting_payment',
                 a.end_at + make_interval(hours => ${deadlineHours}::int), a.round
          from auctions a
          where a.status = 'running'
            and a.end_at <= ${now}
            and a.highest_bidder_id is not null
            and a.bid_count > 0
          on conflict (auction_id, round) do nothing
          returning id, auction_id, seller_id, winner_id, amount
        )
        select i.id, i.auction_id, i.seller_id, i.winner_id, i.amount, a.title
        from inserted i
        join auctions a on a.id = i.auction_id
      `.execute(db);

      return result.rows;
    },

    async processOverdue(now, policy) {
      let defaulted = 0;
      let reopened = 0;
      const events: OverdueEvent[] = [];

      for (;;) {
        const outcome = await db.transaction().execute(async (trx) => {
          const settlement = await trx
            .selectFrom("settlements")
            .selectAll()
            .where("status", "=", "awaiting_payment")
            .where("due_at", "<=", now)
            .orderBy("id")
            .limit(1)
            .forUpdate()
            .skipLocked()
            .executeTakeFirst();

          if (!settlement) return undefined;

          await trx
            .updateTable("settlements")
            .set({ status: "defaulted" })
            .where("id", "=", settlement.id)
            .execute();

          const prior = await trx
            .selectFrom("penalties")
            .select(sql<number>`count(*)`.as("n"))
            .where("user_id", "=", settlement.winner_id)
            .where("status", "<>", "waived")
            .executeTakeFirstOrThrow();

          const fine = computeFine(settlement.amount, Number(prior.n), {
            min: policy.fineMin,
            max: policy.fineMax,
          });

          await trx
            .insertInto("penalties")
            .values({
              user_id: settlement.winner_id,
              settlement_id: settlement.id,
              auction_id: settlement.auction_id,
              amount: fine.amount,
              rate_percent: fine.ratePercent,
              created_at: now,
            })
            .execute();

          if (fine.suspend) {
            await trx
              .updateTable("users")
              .set({ status: "suspended" })
              .where("id", "=", settlement.winner_id)
              .execute();
          }

          await trx
            .updateTable("bids")
            .set({ status: "void" })
            .where("auction_id", "=", settlement.auction_id)
            .where("user_id", "=", settlement.winner_id)
            .where("status", "=", "active")
            .execute();

          const auction = await trx
            .selectFrom("auctions")
            .select(["id", "round", "title"])
            .where("id", "=", settlement.auction_id)
            .forUpdate()
            .executeTakeFirstOrThrow();

          const top = await trx
            .selectFrom("bids")
            .select(["user_id", "amount"])
            .where("auction_id", "=", auction.id)
            .where("status", "=", "active")
            .orderBy("amount", "desc")
            .limit(1)
            .executeTakeFirst();

          const remaining = await trx
            .selectFrom("bids")
            .select(sql<number>`count(*)`.as("n"))
            .where("auction_id", "=", auction.id)
            .where("status", "=", "active")
            .executeTakeFirstOrThrow();

          const canReopen = auction.round <= policy.maxReopens;

          await trx
            .updateTable("auctions")
            .set({
              highest_bid: top?.amount ?? null,
              highest_bidder_id: top?.user_id ?? null,
              bid_count: Number(remaining.n),
              ...(canReopen
                ? {
                    round: auction.round + 1,
                    end_at: new Date(
                      now.getTime() + policy.reopenMinutes * 60_000,
                    ),
                  }
                : {}),
            })
            .where("id", "=", auction.id)
            .execute();

          return {
            reopened: canReopen,
            event: {
              settlementId: settlement.id,
              auctionId: auction.id,
              title: auction.title,
              winnerId: settlement.winner_id,
              sellerId: settlement.seller_id,
              fineAmount: fine.amount,
              reopened: canReopen,
            } satisfies OverdueEvent,
          };
        });

        if (!outcome) break;

        events.push(outcome.event);
        defaulted += 1;

        if (outcome.reopened) reopened += 1;
      }

      return { defaulted, reopened, events };
    },

    async applyRetention(now, retentionHours) {
      const cutoff = new Date(now.getTime() - retentionHours * 3_600_000);

      const hidden = await db
        .updateTable("auctions")
        .set({ hidden_at: now })
        .where("hidden_at", "is", null)
        .where(
          "id",
          "in",
          db
            .selectFrom("settlements")
            .select("auction_id")
            .where("status", "in", ["paid", "shipped", "completed"])
            .where("paid_at", "<=", cutoff),
        )
        .executeTakeFirst();

      const purged = await db
        .updateTable("settlements")
        .set({
          recipient_name: null,
          phone: null,
          postal_code: null,
          address: null,
          purged_at: now,
        })
        .where("purged_at", "is", null)
        .where("recipient_name", "is not", null)
        .where("status", "in", ["shipped", "completed"])
        .where(sql<boolean>`coalesce(completed_at, shipped_at) <= ${cutoff}`)
        .executeTakeFirst();

      return {
        hidden: Number(hidden.numUpdatedRows),
        purged: Number(purged.numUpdatedRows),
      };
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

    async findPayment(reference) {
      const payment = await db
        .selectFrom("payments")
        .selectAll()
        .where("gateway_reference", "=", reference)
        .executeTakeFirst();

      if (!payment) return undefined;

      const common = {
        id: payment.id,
        settlement_id: payment.settlement_id,
        penalty_id: payment.penalty_id,
        gateway: payment.gateway,
        gateway_reference: payment.gateway_reference,
        amount: payment.amount,
        status: payment.status,
      };

      if (payment.settlement_id !== null) {
        const row = await db
          .selectFrom("settlements as s")
          .innerJoin("auctions as a", "a.id", "s.auction_id")
          .select(["s.winner_id", "a.title"])
          .where("s.id", "=", payment.settlement_id)
          .executeTakeFirstOrThrow();

        return {
          ...common,
          kind: "settlement",
          payer_id: row.winner_id,
          auction_title: row.title,
        };
      }

      const row = await db
        .selectFrom("penalties as f")
        .innerJoin("auctions as a", "a.id", "f.auction_id")
        .select(["f.user_id", "a.title"])
        .where("f.id", "=", payment.penalty_id!)
        .executeTakeFirstOrThrow();

      return {
        ...common,
        kind: "penalty",
        payer_id: row.user_id,
        auction_title: row.title,
      };
    },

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

        if (payment.penalty_id !== null) {
          const penalty = await trx
            .selectFrom("penalties")
            .select(["id", "status"])
            .where("id", "=", payment.penalty_id)
            .forUpdate()
            .executeTakeFirstOrThrow();

          if (penalty.status === "paid") {
            await close("failed");
            return "duplicate";
          }

          if (penalty.status === "waived") {
            await close("failed");
            return "penalty_closed";
          }

          await close("succeeded");

          await trx
            .updateTable("penalties")
            .set({ status: "paid", paid_at: now })
            .where("id", "=", penalty.id)
            .execute();

          return "paid";
        }

        if (payment.settlement_id === null) {
          await close("failed");
          return "unknown";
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
