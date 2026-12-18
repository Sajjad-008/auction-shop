import { randomUUID } from "node:crypto";
import { AppError, messages } from "../../errors.js";
import type { PublicUser } from "../identity/service.js";
import { noopNotifier } from "../notifications/notifier.js";
import type { Notifier } from "../notifications/notifier.js";
import { templates } from "../notifications/templates.js";
import type { SimulatedGateway } from "../settlements/gateway.js";
import { noopAuditor } from "../audit/auditor.js";
import type { Auditor } from "../audit/auditor.js";
import type { PenaltiesRepository, PenaltyRecord } from "./repository.js";

export interface PenaltiesOptions {
  gateway: SimulatedGateway;
  notifier?: Notifier;
  auditor?: Auditor;
  now?: () => Date;
}

const toDto = (p: PenaltyRecord) => ({
  id: p.id,
  auctionId: p.auction_id,
  auctionTitle: p.auction_title,
  amount: p.amount,
  ratePercent: p.rate_percent,
  status: p.status,
  createdAt: p.created_at.toISOString(),
  paidAt: p.paid_at ? p.paid_at.toISOString() : null,
  waiveReason: p.waive_reason,
});

const toAdminDto = (p: PenaltyRecord) => ({
  ...toDto(p),
  userId: p.user_id,
  userName: p.user_name,
  userEmail: p.user_email,
});

const notFound = () =>
  new AppError(404, "PENALTY_NOT_FOUND", messages.penaltyNotFound);

export const createPenaltiesService = (
  repo: PenaltiesRepository,
  options: PenaltiesOptions,
) => {
  const { gateway } = options;
  const now = options.now ?? (() => new Date());
  const notifier = options.notifier ?? noopNotifier;
  const auditor = options.auditor ?? noopAuditor;

  return {
    async listMine(user: PublicUser) {
      return (await repo.listForUser(user.id)).map(toDto);
    },

    async startPayment(id: number, user: PublicUser) {
      const penalty = await repo.findById(id);
      if (!penalty || penalty.user_id !== user.id) throw notFound();

      if (penalty.status === "paid") {
        throw new AppError(409, "ALREADY_PAID", messages.alreadyPaid);
      }

      if (penalty.status === "waived") {
        throw new AppError(409, "INVALID_STATE", messages.invalidState);
      }

      const created = await gateway.createPayment({
        amount: penalty.amount,
        reference: randomUUID(),
      });

      await repo.insertPayment({
        penaltyId: penalty.id,
        gateway: gateway.name,
        gatewayReference: created.gatewayReference,
        amount: penalty.amount,
      });

      return {
        paymentRef: created.gatewayReference,
        paymentUrl: created.paymentUrl,
      };
    },

    async listAll() {
      return (await repo.listAll()).map(toAdminDto);
    },

    async waive(id: number, admin: PublicUser, reason: string) {
      const waived = await repo.waive(id, admin.id, reason, now());

      if (!waived) {
        const penalty = await repo.findById(id);
        if (!penalty) throw notFound();

        throw new AppError(409, "INVALID_STATE", messages.invalidState);
      }

      const penalty = (await repo.findById(id))!;

      await notifier.notify({
        userId: penalty.user_id,
        ...templates.penaltyWaived({
          title: penalty.auction_title,
        }),
      });

      await auditor.record({
        actorId: admin.id,
        action: "penalty.waive",
        targetType: "penalty",
        targetId: id,
        detail: reason,
      });

      return toAdminDto(penalty);
    },
  };
};

export type PenaltiesService = ReturnType<typeof createPenaltiesService>;
