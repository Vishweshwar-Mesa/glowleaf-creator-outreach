import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AiCall, AuditEvent, Campaign, Correction, Creator, Email, Invitation, Reply, Upload } from "@/lib/types";
import { MANAGER_KINDS, mergeCreator, type EmailFilter, type Store } from "./types";

type Row = Record<string, unknown>;
const UNIQUE_VIOLATION = "23505";

function must<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new Error(`supabase: ${res.error.message}`);
  return res.data;
}

const toEmail = (r: Row): Email => {
  const { to_addr, ...rest } = r;
  return { ...(rest as unknown as Email), to: to_addr as string };
};
const fromEmail = (e: Partial<Email>): Row => {
  const { to, ...rest } = e;
  return to === undefined ? rest : { ...rest, to_addr: to };
};
const toReply = (r: Row): Reply => {
  const { from_addr, ...rest } = r;
  return { ...(rest as unknown as Reply), from: (from_addr as string) ?? null };
};
const toAi = (r: Row): AiCall => ({ ...(r as unknown as AiCall), cost_inr: Number(r.cost_inr) });

/** Production store: Supabase Postgres via the service-role key (server-only). */
export class SupabaseStore implements Store {
  readonly kind = "supabase" as const;
  private db: SupabaseClient;
  constructor(url: string, serviceKey: string, schema = "public") {
    this.db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false }, db: { schema } }) as unknown as SupabaseClient;
  }

  async getSetting<T>(key: string) {
    const data = must(await this.db.from("settings").select("value").eq("key", key).maybeSingle());
    return (data?.value ?? null) as T | null;
  }
  async setSetting(key: string, value: unknown) {
    must(await this.db.from("settings").upsert({ key, value, updated_at: new Date().toISOString() }));
  }

  async findUploadByKey(key: string) {
    return must(await this.db.from("uploads").select("*").eq("idempotency_key", key).maybeSingle()) as Upload | null;
  }
  async insertUpload(u: Upload) {
    const res = await this.db.from("uploads").insert(u).select().single();
    if (res.error?.code === UNIQUE_VIOLATION) return { upload: (await this.findUploadByKey(u.idempotency_key))!, duplicate: true };
    return { upload: must(res) as Upload, duplicate: false };
  }
  async updateUpload(id: string, patch: Partial<Upload>) {
    must(await this.db.from("uploads").update(patch).eq("id", id));
  }
  async getUpload(id: string) {
    return must(await this.db.from("uploads").select("*").eq("id", id).maybeSingle()) as Upload | null;
  }
  async listUploads() {
    return must(await this.db.from("uploads").select("*").order("created_at")) as Upload[];
  }

  async upsertCreator(c: Creator): Promise<Creator> {
    const email = c.email.toLowerCase();
    const cur = must(await this.db.from("creators").select("*").eq("email", email).maybeSingle()) as Creator | null;
    if (cur) {
      const next = mergeCreator(cur, c);
      return must(await this.db.from("creators").update(next).eq("id", cur.id).select().single()) as Creator;
    }
    const res = await this.db.from("creators").insert({ ...c, email }).select().single();
    if (res.error?.code === UNIQUE_VIOLATION) return this.upsertCreator(c); // raced with another insert
    return must(res) as Creator;
  }
  async listCreators() {
    return must(await this.db.from("creators").select("*").order("name")) as Creator[];
  }
  async getCreator(id: string) {
    return must(await this.db.from("creators").select("*").eq("id", id).maybeSingle()) as Creator | null;
  }
  async updateCreator(id: string, patch: Partial<Creator>) {
    const rest = { ...patch };
    delete rest.id;
    return must(await this.db.from("creators").update(rest).eq("id", id).select().maybeSingle()) as Creator | null;
  }

  async upsertCampaign(c: Campaign): Promise<Campaign> {
    const cur = must(await this.db.from("campaigns").select("*").ilike("name", c.name.replace(/[%_]/g, "\\$&")).maybeSingle()) as Campaign | null;
    if (cur) return cur;
    const res = await this.db.from("campaigns").insert(c).select().single();
    if (res.error?.code === UNIQUE_VIOLATION) return this.upsertCampaign(c);
    return must(res) as Campaign;
  }
  async listCampaigns() {
    return must(await this.db.from("campaigns").select("*").order("created_at", { ascending: false })) as Campaign[];
  }
  async getCampaign(id: string) {
    return must(await this.db.from("campaigns").select("*").eq("id", id).maybeSingle()) as Campaign | null;
  }

  async insertInvitations(list: Invitation[]) {
    if (list.length) must(await this.db.from("invitations").insert(list));
  }
  async getInvitation(id: string) {
    return must(await this.db.from("invitations").select("*").eq("id", id).maybeSingle()) as Invitation | null;
  }
  async listInvitations(filter: { upload_id?: string; campaign_id?: string } = {}) {
    let q = this.db.from("invitations").select("*").order("created_at").order("invite_id");
    if (filter.upload_id) q = q.eq("upload_id", filter.upload_id);
    if (filter.campaign_id) q = q.eq("campaign_id", filter.campaign_id);
    return must(await q) as Invitation[];
  }
  async findInvitationsByInviteId(inviteId: string) {
    return must(
      await this.db.from("invitations").select("*").eq("invite_id", inviteId).order("created_at", { ascending: false }),
    ) as Invitation[];
  }
  async updateInvitation(id: string, expectedVersion: number, patch: Partial<Invitation>) {
    const rows = must(
      await this.db
        .from("invitations")
        .update({ ...patch, version: expectedVersion + 1 })
        .eq("id", id)
        .eq("version", expectedVersion)
        .select(),
    ) as Invitation[];
    return rows[0] ?? null;
  }

  async insertEmail(e: Email) {
    const res = await this.db.from("emails").insert(fromEmail(e)).select().single();
    if (res.error?.code === UNIQUE_VIOLATION) {
      const existing = must(await this.db.from("emails").select("*").eq("idempotency_key", e.idempotency_key).single());
      return { email: toEmail(existing as Row), duplicate: true };
    }
    return { email: toEmail(must(res) as Row), duplicate: false };
  }
  async updateEmail(id: string, patch: Partial<Email>) {
    must(await this.db.from("emails").update(fromEmail(patch)).eq("id", id));
  }
  async listEmails(f: EmailFilter = {}) {
    let q = this.db.from("emails").select("*").order("created_at");
    if (f.invitation_id) q = q.eq("invitation_id", f.invitation_id);
    if (f.invite_id) q = q.eq("invite_id", f.invite_id);
    if (f.to) q = q.eq("to_addr", f.to.toLowerCase());
    if (f.upload_id) q = q.eq("upload_id", f.upload_id);
    return (must(await q) as Row[]).map(toEmail);
  }
  async countEmailsSince(iso: string) {
    const rows = must(
      await this.db.from("emails").select("kind").gte("created_at", iso).neq("status", "blocked"),
    ) as { kind: string }[];
    return { total: rows.length, creator: rows.filter((r) => !MANAGER_KINDS.has(r.kind)).length };
  }

  async insertReply(r: Reply) {
    const { from, ...rest } = r;
    const res = await this.db.from("replies").insert({ ...rest, from_addr: from }).select().single();
    if (res.error?.code === UNIQUE_VIOLATION) {
      const existing = must(await this.db.from("replies").select("*").eq("dedupe_key", r.dedupe_key).single());
      return { reply: toReply(existing as Row), duplicate: true };
    }
    return { reply: toReply(must(res) as Row), duplicate: false };
  }
  async updateReply(id: string, patch: Partial<Reply>) {
    const { from, ...rest } = patch;
    must(await this.db.from("replies").update(from === undefined ? rest : { ...rest, from_addr: from }).eq("id", id));
  }
  async listReplies(f: { invitation_id?: string } = {}) {
    let q = this.db.from("replies").select("*").order("created_at");
    if (f.invitation_id) q = q.eq("invitation_id", f.invitation_id);
    return (must(await q) as Row[]).map(toReply);
  }

  async insertAiCall(c: AiCall) {
    must(await this.db.from("ai_calls").insert(c));
  }
  async listAiCalls(sinceIso: string) {
    return (must(await this.db.from("ai_calls").select("*").gte("created_at", sinceIso).order("created_at")) as Row[]).map(toAi);
  }

  async insertCorrection(c: Correction) {
    must(await this.db.from("corrections").insert(c));
  }
  async listCorrections(sinceIso?: string) {
    let q = this.db.from("corrections").select("*").order("created_at");
    if (sinceIso) q = q.gte("created_at", sinceIso);
    return must(await q) as Correction[];
  }

  async isSuppressed(email: string) {
    const data = must(await this.db.from("suppressions").select("email").eq("email", email.toLowerCase()).maybeSingle());
    return !!data;
  }
  async addSuppression(email: string, reason: string, at: string) {
    must(
      await this.db
        .from("suppressions")
        .upsert({ email: email.toLowerCase(), reason, created_at: at }, { onConflict: "email", ignoreDuplicates: true }),
    );
  }

  async insertEvent(e: AuditEvent) {
    must(await this.db.from("events").insert(e));
  }
  async listEvents(f: { invitation_id?: string } = {}) {
    let q = this.db.from("events").select("*").order("created_at");
    if (f.invitation_id) q = q.eq("invitation_id", f.invitation_id);
    return must(await q) as AuditEvent[];
  }
}
