import type { TicketStatus } from "../../db/types.js";
import { AppError, messages } from "../../errors.js";
import { detectImageType } from "../auctions/imageType.js";
import { can } from "../identity/access.js";
import type { PublicUser } from "../identity/service.js";
import { noopNotifier } from "../notifications/notifier.js";
import type { Notifier } from "../notifications/notifier.js";
import { templates } from "../notifications/templates.js";
import type { TicketRow, TicketsRepository } from "./repository.js";
import type { CreateTicketInput } from "./schemas.js";

const MAX_IMAGES = 2;

const notFound = () =>
  new AppError(404, "TICKET_NOT_FOUND", messages.ticketNotFound);

const summary = (t: TicketRow) => ({
  id: t.id,
  category: t.category,
  title: t.title,
  status: t.status,
  createdAt: t.created_at.toISOString(),
  updatedAt: t.updated_at.toISOString(),
  userName: t.user_name,
});

export const createTicketsService = (
  repo: TicketsRepository,
  options: { now?: () => Date; notifier?: Notifier } = {},
) => {
  const now = options.now ?? (() => new Date());
  const notifier = options.notifier ?? noopNotifier;

  const mustView = async (id: number, user: PublicUser): Promise<TicketRow> => {
    const ticket = await repo.findById(id);
    if (!ticket || (!can(user, "tickets.answer") && ticket.user_id !== user.id))
      throw notFound();
    return ticket;
  };

  const detail = async (id: number) => {
    const ticket = (await repo.findById(id))!;
    const rows = await repo.listMessages(id);

    return {
      ...summary(ticket),
      messages: rows.map((m) => ({
        id: m.id,
        fromSupport: m.from_support,
        authorName: m.author_name,
        text: m.body,
        at: m.created_at.toISOString(),
        images: Array.from(
          { length: m.image_count },
          (_, i) => `/api/v1/tickets/${id}/messages/${m.id}/images/${i + 1}`,
        ),
      })),
    };
  };

  return {
    async create(user: PublicUser, input: CreateTicketInput) {
      const { ticketId, messageId } = await repo.create({
        userId: user.id,
        category: input.category,
        title: input.title,
        body: input.message,
        now: now(),
      });

      return { ticket: await detail(ticketId), messageId };
    },

    async listMine(user: PublicUser) {
      return (await repo.listForUser(user.id)).map(summary);
    },

    async listAll(status?: TicketStatus) {
      return (await repo.listAll(status)).map(summary);
    },

    async getDetail(id: number, user: PublicUser) {
      await mustView(id, user);
      return detail(id);
    },

    async reply(id: number, user: PublicUser, text: string) {
      const ticket = await mustView(id, user);

      if (ticket.status === "closed") {
        throw new AppError(409, "TICKET_CLOSED", messages.ticketClosed);
      }

      const fromSupport =
        can(user, "tickets.answer") && ticket.user_id !== user.id;

      const messageId = await repo.addMessage({
        ticketId: id,
        authorId: user.id,
        fromSupport,
        body: text,
        now: now(),
        status: fromSupport ? "answered" : "open",
      });

      if (fromSupport) {
        await notifier.notify({
          userId: ticket.user_id,
          ...templates.supportReply({
            ticketId: id,
            title: ticket.title,
          }),
        });
      }

      return { ticket: await detail(id), messageId };
    },

    async changeStatus(
      id: number,
      user: PublicUser,
      status: "open" | "closed",
    ) {
      const ticket = await mustView(id, user);

      if (
        can(user, "tickets.answer") &&
        ticket.user_id !== user.id &&
        status !== "closed"
      ) {
        throw new AppError(403, "FORBIDDEN", messages.forbidden);
      }

      await repo.setStatus(id, status, now());
      return detail(id);
    },

    async addImage(
      ticketId: number,
      messageId: number,
      user: PublicUser,
      data: Buffer,
    ) {
      await mustView(ticketId, user);

      const message = await repo.findMessage(ticketId, messageId);

      if (!message || message.author_id !== user.id) {
        throw new AppError(404, "MESSAGE_NOT_FOUND", messages.messageNotFound);
      }

      if (message.image_count >= MAX_IMAGES) {
        throw new AppError(409, "TOO_MANY_IMAGES", messages.tooManyImages);
      }

      const type = detectImageType(data);

      if (!type) {
        throw new AppError(415, "INVALID_IMAGE", messages.invalidImage);
      }

      await repo.saveImage(messageId, message.image_count + 1, type, data);
    },

    async getImage(
      ticketId: number,
      messageId: number,
      position: number,
      user: PublicUser,
    ) {
      await mustView(ticketId, user);

      if (!(await repo.findMessage(ticketId, messageId))) {
        throw new AppError(404, "MESSAGE_NOT_FOUND", messages.messageNotFound);
      }

      const image = await repo.findImage(messageId, position);

      if (!image) {
        throw new AppError(404, "MESSAGE_NOT_FOUND", messages.messageNotFound);
      }

      return image;
    },
  };
};

export type TicketsService = ReturnType<typeof createTicketsService>;
