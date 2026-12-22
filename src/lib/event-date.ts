import type { createFormatter } from "next-intl";

export function formatEventDate(format: ReturnType<typeof createFormatter>, date: Date) {
  return format.dateTime(date, { dateStyle: "full", timeStyle: "short" });
}
