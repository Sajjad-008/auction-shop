import type { DayCount } from "../types";

export const dayLabel = (iso: string): string =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("fa-IR", {
    month: "numeric",
    day: "numeric",
  });

export const toBars = (days: DayCount[]) =>
  days.map((d) => ({ label: dayLabel(d.day), value: d.n }));
