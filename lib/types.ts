export const FINAL_STATUSES = ["CONFIRMED", "DECLINED", "NO_RESPONSE", "ESCALATED"] as const;
export const OPEN_STATUSES = ["INVITED", "COUNTERED", "CLARIFYING"] as const;
export type FinalStatus = (typeof FINAL_STATUSES)[number];
export type OpenStatus = (typeof OPEN_STATUSES)[number];
export type InvitationStatus = FinalStatus | OpenStatus;

export const isFinal = (s: InvitationStatus): s is FinalStatus =>
  (FINAL_STATUSES as readonly string[]).includes(s);

export interface CreatorRow {
  creator_id: string;
  name: string;
  email: string;
  niche: string;
  standard_fee: number;
  max_fee: number;
}

export interface InvitationRow {
  invite_id: string;
  creator_id: string;
  campaign: string;
  deliverables: string;
  post_deadline: string;
  manager_email: string;
}

export interface Upload {
  id: string;
  idempotency_key: string;
  created_at: string; // ISO, on the app clock
  accepted: boolean;
  errors: string[];
  warnings: string[];
  manager_emails: string[];
  invitation_count: number;
  summary_sent_at: string | null;
}

/** Creator bank: one row per creator (unique email), reused across campaigns. */
export interface Creator {
  id: string;
  code: string; // the roster's creator_id, e.g. GL-C01
  name: string;
  email: string;
  niche: string;
  city: string;
  platform: string; // Instagram, YouTube, ...
  handle: string;
  followers: number | null;
  standard_fee: number;
  max_fee: number;
  tags: string[];
  notes: string;
  source: "roster" | "manual" | "import" | "sample";
  is_sample: boolean;
  created_at: string;
  updated_at: string;
}

/** A campaign groups invitations (one per creator). A creator can be in any number of campaigns. */
export interface Campaign {
  id: string;
  name: string;
  product: string;
  deliverables: string;
  post_deadline: string;
  manager_email: string;
  budget_inr: number | null;
  is_sample: boolean;
  created_at: string;
}

export interface Invitation {
  id: string;
  upload_id: string;
  campaign_id: string | null;
  creator_ref: string | null;
  invite_id: string;
  creator_id: string;
  creator_name: string;
  creator_email: string;
  niche: string;
  standard_fee: number;
  max_fee: number;
  campaign: string;
  deliverables: string;
  post_deadline: string;
  manager_email: string;
  status: InvitationStatus;
  offered_fee: number;
  agreed_fee: number | null;
  counter_count: number;
  clarification_count: number;
  reminder_count: number;
  opted_out: boolean;
  escalation_reason: string | null;
  last_outbound_at: string | null;
  last_inbound_at: string | null;
  created_at: string;
  closed_at: string | null;
  version: number;
}

export type EmailKind =
  | "invite"
  | "reminder"
  | "counter"
  | "propose"
  | "clarify"
  | "confirm"
  | "decline"
  | "holding"
  | "escalation"
  | "summary"
  | "validation_error"
  | "cost_alert"
  | "cost_kill"
  | "halt_notice"
  | "capacity_notice"
  | "connection_test"
  | "summary_details";

export interface Email {
  id: string;
  idempotency_key: string;
  upload_id: string | null;
  invitation_id: string | null;
  invite_id: string | null;
  kind: EmailKind;
  to: string;
  subject: string;
  body: string;
  mode: "sandbox" | "live";
  status: "stored" | "sent" | "failed" | "blocked";
  provider_id: string | null;
  error: string | null;
  created_at: string;
}

export interface Reply {
  id: string;
  dedupe_key: string;
  invitation_id: string;
  invite_id: string;
  from: string | null;
  body: string;
  label: unknown;
  labeler: string;
  decision: string;
  created_at: string;
}

export interface AiCall {
  id: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  cost_inr: number;
  ok: boolean;
  invitation_id: string | null;
  created_at: string;
  /** Seeded history for the cost trends (never today's, so it can't trip the alert or kill switch). */
  is_sample?: boolean;
}

export interface Correction {
  id: string;
  invitation_id: string;
  invite_id: string;
  from_status: InvitationStatus;
  correct_status: FinalStatus;
  note: string;
  created_at: string;
}

export interface AuditEvent {
  id: string;
  invitation_id: string | null;
  upload_id: string | null;
  type: string;
  detail: Record<string, unknown>;
  created_at: string;
}
