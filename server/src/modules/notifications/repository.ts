import { sql } from "kysely";
import type { Kysely } from "kysely";
import type { Database, NotificationType } from "../../db/types.js";
import type { NewNotification } from "./notifier.js";

export interface NotificationRecord {
  id: number;
  type: NotificationType;
  title: string;
  text: string;
  link: string | null;
  read_at: Date | null;
  created_at: Date;
}

export interface NotificationsRepository {
  insert(input: NewNotification): Promise<void>;
  list(userId: number, limit: number): Promise<NotificationRecord[]>;
  markRead(userId: number, id: number, now: Date): Promise<boolean>;
  markAllRead(userId: number, now: Date): Promise<void>;
  remove(userId: number, id: number): Promise<boolean>;
}

export const createNotificationsRepository = (
  db: Kysely<Database>,
): NotificationsRepository => ({
  async insert(input) {
    await db
      .insertInto("notifications")
      .values({
        user_id: input.userId,
        type: input.type,
        title: input.title,
        text: input.text,
        link: input.link ?? null,
      })
      .execute();
  },

  list: (userId, limit) =>
    db
      .selectFrom("notifications")
      .select(["id", "type", "title", "text", "link", "read_at", "created_at"])
      .where("user_id", "=", userId)
      .orderBy("created_at", "desc")
      .orderBy("id", "desc")
      .limit(limit)
      .execute(),

  async markRead(userId, id, now) {
    const result = await db
      .updateTable("notifications")
      .set({ read_at: sql<Date>`coalesce(read_at, ${now})` })
      .where("id", "=", id)
      .where("user_id", "=", userId)
      .executeTakeFirst();
    return Number(result.numUpdatedRows) > 0;
  },

  async markAllRead(userId, now) {
    await db
      .updateTable("notifications")
      .set({ read_at: now })
      .where("user_id", "=", userId)
      .where("read_at", "is", null)
      .execute();
  },

  async remove(userId, id) {
    const result = await db
      .deleteFrom("notifications")
      .where("id", "=", id)
      .where("user_id", "=", userId)
      .executeTakeFirst();
    return Number(result.numDeletedRows) > 0;
  },
});
