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

export interface Invitation {
  id: string;
  upload_id: string;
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
  | "capacity_notice";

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
