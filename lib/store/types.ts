import type { AiCall, AuditEvent, Correction, Email, Invitation, Reply, Upload } from "@/lib/types";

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

  insertInvitations(list: Invitation[]): Promise<void>;
  getInvitation(id: string): Promise<Invitation | null>;
  listInvitations(filter?: { upload_id?: string }): Promise<Invitation[]>;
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
]);
