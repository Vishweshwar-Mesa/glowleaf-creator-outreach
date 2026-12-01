import type { AiCall, AuditEvent, Campaign, Correction, Creator, Email, Invitation, Reply, Upload } from "@/lib/types";
import { MANAGER_KINDS, mergeCreator, type EmailFilter, type Store } from "./types";

const clone = <T>(v: T): T => structuredClone(v);
const byCreated = <T extends { created_at: string }>(a: T, b: T) => a.created_at.localeCompare(b.created_at);

/** In-process store for local dev, unit tests and CI evals. Not durable. */
export class MemoryStore implements Store {
  readonly kind = "memory" as const;
  private settings = new Map<string, unknown>();
  private uploads = new Map<string, Upload>();
  private invitations = new Map<string, Invitation>();
  private creators = new Map<string, Creator>();
  private campaigns = new Map<string, Campaign>();
  private emails = new Map<string, Email>();
  private replies = new Map<string, Reply>();
  private aiCalls: AiCall[] = [];
  private corrections: Correction[] = [];
  private suppressions = new Map<string, { reason: string; at: string }>();
  private events: AuditEvent[] = [];

  async getSetting<T>(key: string) {
    return (this.settings.has(key) ? clone(this.settings.get(key)) : null) as T | null;
  }
  async setSetting(key: string, value: unknown) {
    this.settings.set(key, clone(value));
  }

  async findUploadByKey(key: string) {
    const u = [...this.uploads.values()].find((x) => x.idempotency_key === key);
    return u ? clone(u) : null;
  }
  async insertUpload(u: Upload) {
    const existing = await this.findUploadByKey(u.idempotency_key);
    if (existing) return { upload: existing, duplicate: true };
    this.uploads.set(u.id, clone(u));
    return { upload: clone(u), duplicate: false };
  }
  async updateUpload(id: string, patch: Partial<Upload>) {
    const u = this.uploads.get(id);
    if (u) this.uploads.set(id, { ...u, ...clone(patch) });
  }
  async getUpload(id: string) {
    const u = this.uploads.get(id);
    return u ? clone(u) : null;
  }
  async listUploads() {
    return [...this.uploads.values()].sort(byCreated).map(clone);
  }

  async upsertCreator(c: Creator) {
    const cur = [...this.creators.values()].find((x) => x.email === c.email.toLowerCase());
    const next = cur ? mergeCreator(cur, c) : { ...c, email: c.email.toLowerCase() };
    this.creators.set(next.id, clone(next));
    return clone(next);
  }
  async listCreators() {
    return [...this.creators.values()].sort((a, b) => a.name.localeCompare(b.name)).map(clone);
  }
  async getCreator(id: string) {
    const c = this.creators.get(id);
    return c ? clone(c) : null;
  }
  async updateCreator(id: string, patch: Partial<Creator>) {
    const c = this.creators.get(id);
    if (!c) return null;
    const next = { ...c, ...clone(patch), id: c.id };
    this.creators.set(id, next);
    return clone(next);
  }

  async upsertCampaign(c: Campaign) {
    const cur = [...this.campaigns.values()].find((x) => x.name.toLowerCase() === c.name.toLowerCase());
    if (cur) return clone(cur);
    this.campaigns.set(c.id, clone(c));
    return clone(c);
  }
  async listCampaigns() {
    return [...this.campaigns.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(clone);
  }
  async getCampaign(id: string) {
    const c = this.campaigns.get(id);
    return c ? clone(c) : null;
  }

  async insertInvitations(list: Invitation[]) {
    for (const i of list) this.invitations.set(i.id, clone(i));
  }
  async getInvitation(id: string) {
    const i = this.invitations.get(id);
    return i ? clone(i) : null;
  }
  async listInvitations(filter: { upload_id?: string; campaign_id?: string } = {}) {
    return [...this.invitations.values()]
      .filter((i) => (!filter.upload_id || i.upload_id === filter.upload_id) && (!filter.campaign_id || i.campaign_id === filter.campaign_id))
      .sort((a, b) => byCreated(a, b) || a.invite_id.localeCompare(b.invite_id))
      .map(clone);
  }
  async findInvitationsByInviteId(inviteId: string) {
    return [...this.invitations.values()]
      .filter((i) => i.invite_id === inviteId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(clone);
  }
  async updateInvitation(id: string, expectedVersion: number, patch: Partial<Invitation>) {
    const cur = this.invitations.get(id);
    if (!cur || cur.version !== expectedVersion) return null;
    const next = { ...cur, ...clone(patch), version: cur.version + 1 };
    for (const k of ["counter_count", "clarification_count", "reminder_count"] as const)
      if (next[k] > 1) throw new Error(`check constraint: ${k} <= 1`);
    this.invitations.set(id, next);
    return clone(next);
  }

  async insertEmail(e: Email) {
    const existing = [...this.emails.values()].find((x) => x.idempotency_key === e.idempotency_key);
    if (existing) return { email: clone(existing), duplicate: true };
    this.emails.set(e.id, clone(e));
    return { email: clone(e), duplicate: false };
  }
  async updateEmail(id: string, patch: Partial<Email>) {
    const e = this.emails.get(id);
    if (e) this.emails.set(id, { ...e, ...clone(patch) });
  }
  async listEmails(f: EmailFilter = {}) {
    return [...this.emails.values()]
      .filter(
        (e) =>
          (!f.invitation_id || e.invitation_id === f.invitation_id) &&
          (!f.invite_id || e.invite_id === f.invite_id) &&
          (!f.to || e.to === f.to.toLowerCase()) &&
          (!f.upload_id || e.upload_id === f.upload_id),
      )
      .sort(byCreated)
      .map(clone);
  }
  async countEmailsSince(iso: string) {
    const list = [...this.emails.values()].filter((e) => e.created_at >= iso && e.status !== "blocked");
    return { total: list.length, creator: list.filter((e) => !MANAGER_KINDS.has(e.kind)).length };
  }

  async insertReply(r: Reply) {
    const existing = [...this.replies.values()].find((x) => x.dedupe_key === r.dedupe_key);
    if (existing) return { reply: clone(existing), duplicate: true };
    this.replies.set(r.id, clone(r));
    return { reply: clone(r), duplicate: false };
  }
  async updateReply(id: string, patch: Partial<Reply>) {
    const r = this.replies.get(id);
    if (r) this.replies.set(id, { ...r, ...clone(patch) });
  }
  async listReplies(f: { invitation_id?: string } = {}) {
    return [...this.replies.values()].filter((r) => !f.invitation_id || r.invitation_id === f.invitation_id).sort(byCreated).map(clone);
  }

  async insertAiCall(c: AiCall) {
    this.aiCalls.push(clone(c));
  }
  async listAiCalls(sinceIso: string) {
    return this.aiCalls.filter((c) => c.created_at >= sinceIso).map(clone);
  }

  async insertCorrection(c: Correction) {
    this.corrections.push(clone(c));
  }
  async listCorrections(sinceIso?: string) {
    return this.corrections.filter((c) => !sinceIso || c.created_at >= sinceIso).map(clone);
  }

  async isSuppressed(email: string) {
    return this.suppressions.has(email.toLowerCase());
  }
  async addSuppression(email: string, reason: string, at: string) {
    if (!this.suppressions.has(email.toLowerCase())) this.suppressions.set(email.toLowerCase(), { reason, at });
  }

  async insertEvent(e: AuditEvent) {
    this.events.push(clone(e));
  }
  async listEvents(f: { invitation_id?: string } = {}) {
    return this.events.filter((e) => !f.invitation_id || e.invitation_id === f.invitation_id).map(clone);
  }
}
