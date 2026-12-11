import type { AiCall, AuditEvent, Campaign, Correction, Creator, Email, Invitation, Reply, Upload } from "@/lib/types";

export interface EmailFilter {
  invitation_id?: string;
  invite_id?: string;
  to?: string;
  upload_id?: string;
}

export interface Store {
  readonly kind: "memory" | "supabase";
  getSetting<T = unknown>(key: string): Promise<T | null>;
  setSetting(key: string, value: unknown): Promise<void>;

  findUploadByKey(key: string): Promise<Upload | null>;
  /** Returns duplicate=true (and the existing row) if the idempotency key already exists. */
  insertUpload(u: Upload): Promise<{ upload: Upload; duplicate: boolean }>;
  updateUpload(id: string, patch: Partial<Upload>): Promise<void>;
  getUpload(id: string): Promise<Upload | null>;
  listUploads(): Promise<Upload[]>;

  /** Creator bank: insert, or merge into the row with the same email (empty incoming fields keep the old value). */
  upsertCreator(c: Creator): Promise<Creator>;
  listCreators(): Promise<Creator[]>;
  getCreator(id: string): Promise<Creator | null>;
  updateCreator(id: string, patch: Partial<Creator>): Promise<Creator | null>;

  /** Find a campaign by name (case-insensitive) or create it. */
  upsertCampaign(c: Campaign): Promise<Campaign>;
  listCampaigns(): Promise<Campaign[]>;
  getCampaign(id: string): Promise<Campaign | null>;

  insertInvitations(list: Invitation[]): Promise<void>;
  getInvitation(id: string): Promise<Invitation | null>;
  listInvitations(filter?: { upload_id?: string; campaign_id?: string }): Promise<Invitation[]>;
  /** Newest upload first. */
  findInvitationsByInviteId(inviteId: string): Promise<Invitation[]>;
  /** Optimistic concurrency: applies only if version matches; bumps version. Null on conflict. */
  updateInvitation(id: string, expectedVersion: number, patch: Partial<Invitation>): Promise<Invitation | null>;

  insertEmail(e: Email): Promise<{ email: Email; duplicate: boolean }>;
  updateEmail(id: string, patch: Partial<Email>): Promise<void>;
  listEmails(filter?: EmailFilter): Promise<Email[]>;
  countEmailsSince(iso: string): Promise<{ total: number; creator: number }>;

  insertReply(r: Reply): Promise<{ reply: Reply; duplicate: boolean }>;
  updateReply(id: string, patch: Partial<Reply>): Promise<void>;
  listReplies(filter?: { invitation_id?: string }): Promise<Reply[]>;

  insertAiCall(c: AiCall): Promise<void>;
  listAiCalls(sinceIso: string): Promise<AiCall[]>;

  insertCorrection(c: Correction): Promise<void>;
  listCorrections(sinceIso?: string): Promise<Correction[]>;

  isSuppressed(email: string): Promise<boolean>;
  addSuppression(email: string, reason: string, at: string): Promise<void>;

  insertEvent(e: AuditEvent): Promise<void>;
  listEvents(filter?: { invitation_id?: string }): Promise<AuditEvent[]>;
}

export const MANAGER_KINDS = new Set([
  "escalation",
  "summary",
  "validation_error",
  "cost_alert",
  "cost_kill",
  "halt_notice",
  "capacity_notice",
  "connection_test",
  "summary_details",
]);

/** Merge rule for the creator bank: incoming non-empty values win; identity (id, code, created_at) is kept. */
export function mergeCreator(cur: Creator, inc: Creator): Creator {
  const pick = <K extends keyof Creator>(k: K) => {
    const v = inc[k];
    return v === "" || v === null || v === undefined || (Array.isArray(v) && !v.length) ? cur[k] : v;
  };
  return {
    ...cur,
    name: pick("name"),
    niche: pick("niche"),
    city: pick("city"),
    platform: pick("platform"),
    handle: pick("handle"),
    followers: pick("followers"),
    standard_fee: pick("standard_fee"),
    max_fee: pick("max_fee"),
    tags: pick("tags"),
    notes: pick("notes"),
    is_sample: cur.is_sample && inc.is_sample,
    updated_at: inc.updated_at,
  };
}
