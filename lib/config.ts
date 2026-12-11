import { z } from "zod";

const num = (def: number) =>
  z.preprocess((v) => (v === undefined || v === "" ? def : Number(v)), z.number().finite().nonnegative());

const schema = z.object({
  GEMINI_API_KEY: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM: z.string().optional(),
  /** Where creators' replies go (an address on the Resend receiving domain); defaults to RESEND_FROM. */
  RESEND_REPLY_TO: z.string().optional(),
  /** Signing secret of the Resend "email.received" webhook pointing at /api/inbound. */
  RESEND_WEBHOOK_SECRET: z.string().optional(),
  /** Who sends and receives in live mode: Resend (own domain) or the manager's Gmail via Google OAuth. */
  EMAIL_PROVIDER: z.preprocess((v) => (v ? v : "resend"), z.enum(["resend", "gmail"])),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /** Encrypts the stored Gmail refresh token. Long random string. */
  AUTH_SECRET: z.string().optional(),
  /** Comma-separated Google accounts that may be connected as the sending Gmail (no login: this only guards the connection). */
  ALLOWED_EMAILS: z.string().optional(),
  SUPABASE_URL: z.string().optional(),
  /** Postgres schema for this copy's tables ("public" for the graded copy, "live" for the live copy). */
  SUPABASE_SCHEMA: z.preprocess((v) => (v ? v : "public"), z.string().regex(/^[a-z_]+$/)),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  TICK_SECRET: z.string().optional(),
  EMAIL_MODE: z.preprocess((v) => (v ? v : "sandbox"), z.enum(["sandbox", "live"])),
  REMINDER_AFTER_MIN: num(40),
  NO_RESPONSE_AFTER_MIN: num(80),
  HARD_STOP_MIN: num(105),
  DAILY_COST_ALERT_INR: num(1000),
  DAILY_COST_KILL_INR: num(10000),
});

export type Config = z.infer<typeof schema>;

export function getConfig(env: Record<string, string | undefined> = process.env): Config {
  return schema.parse(env);
}

/** Capacity limits derived from the Resend free tier (100 emails/day, ~4-5 per creator). */
export const LIMITS = {
  WARN_INVITATIONS_PER_DAY: 20,
  MAX_INVITATIONS_PER_DAY: 25,
  DAILY_EMAIL_CEILING: 100,
  /** Emails kept back for manager notices (summary, escalations) once creators hit the ceiling. */
  MANAGER_EMAIL_RESERVE: 10,
  RETRY_DELAYS_MS: [1000, 2000, 4000] as const,
  CORRECTION_RATE_KILL: 0.2,
  CORRECTION_MIN_SAMPLE: 5,
  /** Business day boundary: IST. */
  TZ_OFFSET_MIN: 330,
} as const;

/**
 * Daily limits depend on who actually sends (G-j). Resend's free tier allows 100 emails/day, so 20/25
 * invitations. A Google Workspace Gmail allows about 2,000/day, so the Gmail live copy allows 80/100
 * invitations and 500 emails, still far below Google's limit.
 */
export function limitsFor(cfg: Pick<Config, "EMAIL_PROVIDER">) {
  return cfg.EMAIL_PROVIDER === "gmail"
    ? { warn: 80, max: 100, ceiling: 500, provider: "Gmail (about 2,000 emails/day)" }
    : { warn: LIMITS.WARN_INVITATIONS_PER_DAY, max: LIMITS.MAX_INVITATIONS_PER_DAY, ceiling: LIMITS.DAILY_EMAIL_CEILING, provider: "the email provider allows 100 emails/day" };
}
