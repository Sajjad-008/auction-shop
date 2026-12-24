import { randomUUID } from "node:crypto";
import type { SettlementStatus } from "../../db/types.js";
import { AppError, messages } from "../../errors.js";
import { can } from "../identity/access.js";
import type { PublicUser } from "../identity/service.js";
import { noopNotifier } from "../notifications/notifier.js";
import type { Notifier } from "../notifications/notifier.js";
import { templates } from "../notifications/templates.js";
import type { SimulatedGateway } from "./gateway.js";
import type {
  OverduePolicy,
  SettlementRecord,
  SettlementsRepository,
} from "./repository.js";
import type { AddressInput } from "./schemas.js";

export interface SettlementPolicy extends OverduePolicy {
  retentionHours: number;
}

export interface SettlementsOptions {
  gateway: SimulatedGateway;
  notifier?: Notifier;
  now?: () => Date;
  deadlineHours?: number;
  policy?: Partial<SettlementPolicy>;
}

const DEFAULT_POLICY: SettlementPolicy = {
  fineMin: 100_000,
  fineMax: 10_000_000,
  reopenMinutes: 1440,
  maxReopens: 2,
  retentionHours: 72,
};

const PAID_STATES: SettlementStatus[] = ["paid", "shipped", "completed"];

const iso = (date: Date | null): string | null =>
  date ? date.toISOString() : null;

const settlementNotFound = () =>
  new AppError(404, "SETTLEMENT_NOT_FOUND", messages.settlementNotFound);
const paymentNotFound = () =>
  new AppError(404, "PAYMENT_NOT_FOUND", messages.paymentNotFound);
const deadlinePassed = () =>
  new AppError(409, "DEADLINE_PASSED", messages.deadlinePassed);
const alreadyPaid = () =>
  new AppError(409, "ALREADY_PAID", messages.alreadyPaid);
const invalidState = () =>
  new AppError(409, "INVALID_STATE", messages.invalidState);

export const createSettlementsService = (
  repo: SettlementsRepository,
  options: SettlementsOptions,
) => {
  const { gateway } = options;
  const now = options.now ?? (() => new Date());
  const notifier = options.notifier ?? noopNotifier;
  const deadlineHours = options.deadlineHours ?? 48;
  const policy: SettlementPolicy = { ...DEFAULT_POLICY, ...options.policy };

  // ساخت سفارش برای مزایده‌های تمام‌شده؛ برنده و فروشنده فقط یک‌بار خبردار می‌شوند
  const ensure = async (): Promise<number> => {
    const created = await repo.ensureSettlements(now(), deadlineHours);

    for (const s of created) {
      await notifier.notify({
        userId: s.winner_id,
        ...templates.won({
          settlementId: s.id,
          title: s.title,
          amount: s.amount,
        }),
      });

      await notifier.notify({
        userId: s.seller_id,
        ...templates.soldToWinner({
          title: s.title,
          amount: s.amount,
        }),
      });
    }

    return created.length;
  };

  const canSeeAddress = (s: SettlementRecord, viewer: PublicUser): boolean =>
    can(viewer, "orders.view_all") ||
    viewer.id === s.winner_id ||
    (viewer.id === s.seller_id && PAID_STATES.includes(s.status));

  const toDto = (s: SettlementRecord, viewer: PublicUser) => ({
    id: s.id,
    auctionId: s.auction_id,
    auctionTitle: s.auction_title,
    amount: s.amount,
    status: s.status,
    round: s.round,
    dueAt: s.due_at.toISOString(),
    createdAt: s.created_at.toISOString(),
    paidAt: iso(s.paid_at),
    shippedAt: iso(s.shipped_at),
    completedAt: iso(s.completed_at),
    hasAddress: s.recipient_name !== null,
    addressPurged: s.purged_at !== null,
    address:
      s.recipient_name !== null && canSeeAddress(s, viewer)
        ? {
            recipientName: s.recipient_name,
            phone: s.phone ?? "",
            postalCode: s.postal_code ?? "",
            address: s.address ?? "",
          }
        : null,
  });

  const mustBeWinner = async (
    id: number,
    user: PublicUser,
  ): Promise<SettlementRecord> => {
    await ensure();
    const found = await repo.findById(id);
    if (!found || found.winner_id !== user.id) throw settlementNotFound();
    return found;
  };

  const overdue = (s: SettlementRecord): boolean =>
    s.status === "defaulted" || s.due_at.getTime() <= now().getTime();

  return {
    async listForWinner(user: PublicUser) {
      await ensure();
      return (await repo.listForWinner(user.id)).map((s) => toDto(s, user));
    },

    async listForSeller(user: PublicUser) {
      await ensure();
      return (await repo.listForSeller(user.id)).map((s) => toDto(s, user));
    },

    async getDetail(id: number, viewer: PublicUser) {
      await ensure();
      const s = await repo.findById(id);
      const allowed =
        s !== undefined &&
        (can(viewer, "orders.view_all") ||
          viewer.id === s.winner_id ||
          viewer.id === s.seller_id);

      if (!s || !allowed) throw settlementNotFound();
      return toDto(s, viewer);
    },

    async saveAddress(id: number, user: PublicUser, input: AddressInput) {
      const s = await mustBeWinner(id, user);
      if (PAID_STATES.includes(s.status)) throw invalidState();
      if (overdue(s)) throw deadlinePassed();

      const saved = await repo.saveAddress(id, input);
      if (!saved) throw invalidState();

      return toDto((await repo.findById(id))!, user);
    },

    async startPayment(id: number, user: PublicUser) {
      const s = await mustBeWinner(id, user);
      if (PAID_STATES.includes(s.status)) throw alreadyPaid();
      if (overdue(s)) throw deadlinePassed();

      if (s.recipient_name === null) {
        throw new AppError(409, "ADDRESS_REQUIRED", messages.addressRequired);
      }

      const reference = randomUUID();
      const created = await gateway.createPayment({
        amount: s.amount,
        reference,
      });

      await repo.insertPayment({
        settlementId: s.id,
        gateway: gateway.name,
        gatewayReference: created.gatewayReference,
        amount: s.amount,
      });

      return {
        paymentRef: created.gatewayReference,
        paymentUrl: created.paymentUrl,
      };
    },

    async getPayment(reference: string, user: PublicUser) {
      const payment = await repo.findPayment(reference);
      if (!payment || payment.payer_id !== user.id) throw paymentNotFound();

      return {
        reference: payment.gateway_reference,
        amount: payment.amount,
        status: payment.status,
        auctionTitle: payment.auction_title,
        kind: payment.kind,
        settlementId: payment.settlement_id,
        penaltyId: payment.penalty_id,
      };
    },

    async submitResult(
      reference: string,
      user: PublicUser,
      outcome: "success" | "failure",
    ) {
      const payment = await repo.findPayment(reference);
      if (!payment || payment.payer_id !== user.id) throw paymentNotFound();

      const target = {
        settlementId: payment.settlement_id,
        penaltyId: payment.penalty_id,
      };

      if (payment.status === "succeeded") {
        if (outcome === "success")
          return { status: "succeeded" as const, ...target };

        throw new AppError(409, "PAYMENT_CLOSED", messages.paymentClosed);
      }

      if (payment.status === "failed") {
        if (outcome === "failure")
          return { status: "failed" as const, ...target };

        throw new AppError(409, "PAYMENT_CLOSED", messages.paymentClosed);
      }

      await gateway.record(reference, outcome);
      const verified = await gateway.verify(reference);

      if (!verified || verified.status === "pending") {
        throw new AppError(409, "PAYMENT_PENDING", messages.paymentPending);
      }

      const status =
        verified.status === "succeeded" && verified.amount === payment.amount
          ? "succeeded"
          : "failed";

      const result = await repo.completePayment(reference, status, now());

      if (result === "paid" && payment.settlement_id !== null) {
        const settlement = await repo.findById(payment.settlement_id);

        if (settlement) {
          await notifier.notify({
            userId: settlement.seller_id,
            ...templates.paid({ title: settlement.auction_title }),
          });
        }
      }

      switch (result) {
        case "paid":
        case "already_succeeded":
          return { status: "succeeded" as const, ...target };

        case "failed":
        case "already_failed":
          return { status: "failed" as const, ...target };

        case "late":
          throw deadlinePassed();

        case "duplicate":
          throw alreadyPaid();

        case "penalty_closed":
          throw invalidState();

        default:
          throw paymentNotFound();
      }
    },

    async ship(id: number, user: PublicUser) {
      const shipped = await repo.markShipped(id, user.id, now());

      if (!shipped) {
        const s = await repo.findById(id);
        if (!s || s.seller_id !== user.id) throw settlementNotFound();
        throw invalidState();
      }

      const settlement = (await repo.findById(id))!;

      await notifier.notify({
        userId: settlement.winner_id,
        ...templates.shipped({
          settlementId: id,
          title: settlement.auction_title,
        }),
      });

      return toDto(settlement, user);
    },

    async confirm(id: number, user: PublicUser) {
      const done = await repo.markCompleted(id, user.id, now());

      if (!done) {
        const s = await repo.findById(id);
        if (!s || s.winner_id !== user.id) throw settlementNotFound();
        throw invalidState();
      }

      return toDto((await repo.findById(id))!, user);
    },

    async sweep() {
      const created = await ensure();
      const { defaulted, reopened, events } = await repo.processOverdue(
        now(),
        policy,
      );

      for (const e of events) {
        await notifier.notify({
          userId: e.winnerId,
          ...templates.defaultedWinner({
            title: e.title,
            fine: e.fineAmount,
          }),
        });

        await notifier.notify({
          userId: e.sellerId,
          ...templates.defaultedSeller({
            title: e.title,
            reopened: e.reopened,
          }),
        });
      }

      const { hidden, purged } = await repo.applyRetention(
        now(),
        policy.retentionHours,
      );

      return { created, defaulted, reopened, hidden, purged };
    },
  };
};

export type SettlementsService = ReturnType<typeof createSettlementsService>;
