import { sql } from "kysely";
import type { Kysely } from "kysely";
import type { Database, TicketStatus } from "../../db/types.js";

export interface TicketRow {
  id: number;
  user_id: number;
  user_name: string;
  category: string;
  title: string;
  status: TicketStatus;
  created_at: Date;
  updated_at: Date;
}

export interface MessageRow {
  id: number;
  from_support: boolean;
  author_name: string;
  body: string;
  created_at: Date;
  image_count: number;
}

export interface TicketsRepository {
  create(input: {
    userId: number;
    category: string;
    title: string;
    body: string;
    now: Date;
  }): Promise<{ ticketId: number; messageId: number }>;
  findById(id: number): Promise<TicketRow | undefined>;
  listForUser(userId: number): Promise<TicketRow[]>;
  listAll(status?: TicketStatus): Promise<TicketRow[]>;
  listMessages(ticketId: number): Promise<MessageRow[]>;
  addMessage(input: {
    ticketId: number;
    authorId: number;
    fromSupport: boolean;
    body: string;
    now: Date;
    status: TicketStatus;
  }): Promise<number>;
  setStatus(id: number, status: TicketStatus, now: Date): Promise<void>;
  findMessage(
    ticketId: number,
    messageId: number,
  ): Promise<
    { id: number; author_id: number; image_count: number } | undefined
  >;
  saveImage(
    messageId: number,
    position: number,
    contentType: string,
    data: Buffer,
  ): Promise<void>;
  findImage(
    messageId: number,
    position: number,
  ): Promise<{ contentType: string; data: Buffer } | undefined>;
}

export const createTicketsRepository = (
  db: Kysely<Database>,
): TicketsRepository => {
  const base = () =>
    db
      .selectFrom("tickets as t")
      .innerJoin("users as u", "u.id", "t.user_id")
      .select([
        "t.id",
        "t.user_id",
        "u.name as user_name",
        "t.category",
        "t.title",
        "t.status",
        "t.created_at",
        "t.updated_at",
      ]);

  const imageCount = sql<number>`(select count(*) from ticket_images i where i.message_id = m.id)`;

  return {
    create: ({ userId, category, title, body, now }) =>
      db.transaction().execute(async (trx) => {
        const ticket = await trx
          .insertInto("tickets")
          .values({
            user_id: userId,
            category,
            title,
            created_at: now,
            updated_at: now,
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        const message = await trx
          .insertInto("ticket_messages")
          .values({
            ticket_id: ticket.id,
            author_id: userId,
            from_support: false,
            body,
            created_at: now,
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        return { ticketId: ticket.id, messageId: message.id };
      }),

    findById: (id) => base().where("t.id", "=", id).executeTakeFirst(),

    listForUser: (userId) =>
      base().where("t.user_id", "=", userId).orderBy("t.id", "desc").execute(),

    listAll: (status) => {
      let query = base();
      if (status) query = query.where("t.status", "=", status);
      return query
        .orderBy("t.updated_at", "desc")
        .orderBy("t.id", "desc")
        .execute();
    },

    listMessages: (ticketId) =>
      db
        .selectFrom("ticket_messages as m")
        .innerJoin("users as u", "u.id", "m.author_id")
        .select([
          "m.id",
          "m.from_support",
          "u.name as author_name",
          "m.body",
          "m.created_at",
          imageCount.as("image_count"),
        ])
        .where("m.ticket_id", "=", ticketId)
        .orderBy("m.id")
        .execute(),

    addMessage: ({ ticketId, authorId, fromSupport, body, now, status }) =>
      db.transaction().execute(async (trx) => {
        const row = await trx
          .insertInto("ticket_messages")
          .values({
            ticket_id: ticketId,
            author_id: authorId,
            from_support: fromSupport,
            body,
            created_at: now,
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        await trx
          .updateTable("tickets")
          .set({ status, updated_at: now })
          .where("id", "=", ticketId)
          .execute();
        return row.id;
      }),

    async setStatus(id, status, now) {
      await db
        .updateTable("tickets")
        .set({ status, updated_at: now })
        .where("id", "=", id)
        .execute();
    },

    findMessage: (ticketId, messageId) =>
      db
        .selectFrom("ticket_messages as m")
        .select(["m.id", "m.author_id", imageCount.as("image_count")])
        .where("m.id", "=", messageId)
        .where("m.ticket_id", "=", ticketId)
        .executeTakeFirst(),

    async saveImage(messageId, position, contentType, data) {
      await db
        .insertInto("ticket_images")
        .values({
          message_id: messageId,
          position,
          content_type: contentType,
          data,
        })
        .execute();
    },

    async findImage(messageId, position) {
      const row = await db
        .selectFrom("ticket_images")
        .select(["content_type", "data"])
        .where("message_id", "=", messageId)
        .where("position", "=", position)
        .executeTakeFirst();
      return row
        ? { contentType: row.content_type, data: row.data }
        : undefined;
    },
  };
};
