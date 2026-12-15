import { AppError, messages } from "../../errors.js";
import type { PublicUser } from "../identity/service.js";
import type {
  NotificationRecord,
  NotificationsRepository,
} from "./repository.js";

const toDto = (n: NotificationRecord) => ({
  id: String(n.id),
  type: n.type,
  title: n.title,
  text: n.text,
  at: n.created_at.toISOString(),
  read: n.read_at !== null,
  link: n.link,
});

const notFound = () =>
  new AppError(404, "NOTIFICATION_NOT_FOUND", messages.notificationNotFound);

export const createNotificationsService = (
  repo: NotificationsRepository,
  options: { now?: () => Date } = {},
) => {
  const now = options.now ?? (() => new Date());

  return {
    async list(user: PublicUser) {
      const items = (await repo.list(user.id, 100)).map(toDto);
      return { items, unread: items.filter((item) => !item.read).length };
    },

    async markRead(user: PublicUser, id: number): Promise<void> {
      if (!(await repo.markRead(user.id, id, now()))) throw notFound();
    },

    async markAllRead(user: PublicUser): Promise<void> {
      await repo.markAllRead(user.id, now());
    },

    async remove(user: PublicUser, id: number): Promise<void> {
      if (!(await repo.remove(user.id, id))) throw notFound();
    },
  };
};

export type NotificationsService = ReturnType<
  typeof createNotificationsService
>;
