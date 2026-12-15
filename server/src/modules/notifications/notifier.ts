import type { NotificationType } from "../../db/types.js";
import type { NotificationsRepository } from "./repository.js";

export interface NewNotification {
  userId: number;
  type: NotificationType;
  title: string;
  text: string;
  link?: string | null;
}

export interface Notifier {
  notify(input: NewNotification): Promise<void>;
}

export const noopNotifier: Notifier = { async notify() {} };

export const createNotifier = (
  repo: NotificationsRepository,
  onError?: (error: unknown) => void,
): Notifier => ({
  async notify(input) {
    try {
      await repo.insert(input);
    } catch (error) {
      onError?.(error);
    }
  },
});
