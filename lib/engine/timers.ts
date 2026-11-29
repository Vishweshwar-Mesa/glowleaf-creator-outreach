import type { Invitation } from "@/lib/types";
import { isFinal } from "@/lib/types";

export interface TimerConfig {
  REMINDER_AFTER_MIN: number;
  NO_RESPONSE_AFTER_MIN: number;
  HARD_STOP_MIN: number;
}

export type TimerAction = "remind" | "no_response" | "hard_stop" | null;

const minutes = (from: string, now: Date) => (now.getTime() - new Date(from).getTime()) / 60000;

/** Pure: which timer (if any) is due for this invitation. */
export function dueTimer(
  inv: Pick<Invitation, "status" | "reminder_count" | "last_outbound_at" | "last_inbound_at">,
  uploadCreatedAt: string,
  now: Date,
  cfg: TimerConfig,
): TimerAction {
  if (isFinal(inv.status)) return null;
  if (minutes(uploadCreatedAt, now) >= cfg.HARD_STOP_MIN) return "hard_stop";
  if (!inv.last_outbound_at) return null;
  const waitingOnCreator = !inv.last_inbound_at || inv.last_inbound_at <= inv.last_outbound_at;
  if (!waitingOnCreator) return null;
  const silent = minutes(inv.last_outbound_at, now);
  if (inv.reminder_count < 1) return silent >= cfg.REMINDER_AFTER_MIN ? "remind" : null;
  return silent >= Math.max(1, cfg.NO_RESPONSE_AFTER_MIN - cfg.REMINDER_AFTER_MIN) ? "no_response" : null;
}

export function summaryDue(statuses: Invitation["status"][], uploadCreatedAt: string, now: Date, cfg: TimerConfig) {
  return statuses.every(isFinal) || minutes(uploadCreatedAt, now) >= cfg.HARD_STOP_MIN;
}
