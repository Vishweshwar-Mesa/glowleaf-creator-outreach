import * as XLSX from "xlsx";
import { z } from "zod";
import type { CreatorRow, InvitationRow } from "@/lib/types";

export const CREATOR_COLUMNS = ["creator_id", "name", "email", "niche", "standard_fee", "max_fee"] as const;
export const INVITATION_COLUMNS = [
  "invite_id",
  "creator_id",
  "campaign",
  "deliverables",
  "post_deadline",
  "manager_email",
] as const;

type RawRow = Record<string, unknown>;
export interface RawWorkbook {
  sheets: Record<string, RawRow[]>; // keyed by original sheet name
  headers: Record<string, string[]>; // header row per sheet (original names)
}

export interface ParseResult {
  ok: boolean;
  creators: CreatorRow[];
  invitations: InvitationRow[];
  errors: string[];
  managerEmails: string[];
}

const emailSchema = z.email();
const norm = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_");

function cellToString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim();
}

function toFee(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = cellToString(v).replace(/[₹,\s]|rs\.?|inr/gi, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Read an xlsx buffer into raw rows; dates become YYYY-MM-DD. */
export function readXlsx(buf: ArrayBuffer | Uint8Array): RawWorkbook {
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const sheets: RawWorkbook["sheets"] = {};
  const headers: RawWorkbook["headers"] = {};
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null, raw: true });
    const head = (rows[0] ?? []).map((h) => cellToString(h));
    headers[name] = head;
    sheets[name] = rows
      .slice(1)
      .filter((r) => r.some((c) => cellToString(c) !== ""))
      .map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? null])));
  }
  return { sheets, headers };
}

/** Accepts `{Creators:[...], Invitations:[...]}` (any key case) or `{sheets:{...}}`. */
export function readJson(input: unknown): RawWorkbook {
  const obj = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const src = (obj.sheets && typeof obj.sheets === "object" ? obj.sheets : obj) as Record<string, unknown>;
  const sheets: RawWorkbook["sheets"] = {};
  const headers: RawWorkbook["headers"] = {};
  for (const [name, rows] of Object.entries(src)) {
    if (!Array.isArray(rows)) continue;
    const clean = rows.filter((r): r is RawRow => !!r && typeof r === "object" && !Array.isArray(r));
    sheets[name] = clean;
    headers[name] = [...new Set(clean.flatMap((r) => Object.keys(r)))];
  }
  return { sheets, headers };
}

/** Sheet by exact name (any case/spacing), else the one sheet whose name contains the stem ("creator", "invit"). */
function findSheet(wb: RawWorkbook, wanted: string, stem: string) {
  const keys = Object.keys(wb.sheets);
  const key = keys.find((k) => norm(k) === norm(wanted)) ?? (keys.filter((k) => k.toLowerCase().includes(stem)).length === 1 ? keys.find((k) => k.toLowerCase().includes(stem)) : undefined);
  return key === undefined ? null : { key, rows: wb.sheets[key], headers: wb.headers[key] ?? [] };
}

/**
 * Header aliases, so a template with "Creator ID", "Standard Fee (₹)" or "Max Approved Fee" still maps to the
 * canonical columns. Matching ignores case, spaces, punctuation and a trailing currency note.
 */
const flat = (s: string) => s.toLowerCase().replace(/\(.*?\)|₹|inr|rs\b/g, "").replace(/[^a-z0-9]/g, "");
const CREATOR_ALIASES: Record<string, string[]> = {
  creator_id: ["creatorid", "creatorcode", "creatorno", "creator", "id"],
  name: ["name", "creatorname", "fullname"],
  email: ["email", "emailid", "emailaddress", "creatoremail", "mail"],
  niche: ["niche", "category", "genre"],
  standard_fee: ["standardfee", "standardrate", "standard", "usualfee", "normalfee", "fee"],
  max_fee: ["maxfee", "maximumfee", "approvedmax", "approvedmaximum", "maxapprovedfee", "approvedmaxfee", "approvedmaximumfee", "maximumapprovedfee", "maxapproved", "max"],
};
const INVITATION_ALIASES: Record<string, string[]> = {
  invite_id: ["inviteid", "invitationid", "invite", "id"],
  creator_id: ["creatorid", "creatorcode", "creator"],
  campaign: ["campaign", "campaignname", "campaignandproduct", "campaignproduct"],
  deliverables: ["deliverables", "deliverable", "expecteddeliverables"],
  post_deadline: ["postdeadline", "postingdeadline", "deadline", "postby", "postdate", "duedate"],
  manager_email: ["manageremail", "brandmanageremail", "manageremailid", "manager", "reportto", "reportingmanageremail"],
};
const TABLES = new Map<readonly string[], Record<string, string[]>>([
  [CREATOR_COLUMNS, CREATOR_ALIASES],
  [INVITATION_COLUMNS, INVITATION_ALIASES],
]);

/** Original header → canonical column (first header that matches each alias, in alias order). */
function headerMap(headers: string[], aliases: Record<string, string[]>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [canonical, list] of Object.entries(aliases)) {
    const exact = headers.find((h) => norm(h) === canonical && !out.has(h));
    const hit = exact ?? list.map((a) => headers.find((h) => flat(h) === a && !out.has(h))).find(Boolean);
    if (hit) out.set(hit, canonical);
  }
  return out;
}

/** Map rows to canonical lower-case column names; extra columns are dropped. */
function canon(rows: RawRow[], cols: readonly string[]): Record<string, unknown>[] {
  const aliases = TABLES.get(cols)!;
  const map = headerMap([...new Set(rows.flatMap((r) => Object.keys(r)))], aliases);
  return rows.map((r) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) {
      const c = map.get(k);
      if (c) out[c] = v;
    }
    return out;
  });
}

/**
 * Validate a workbook. Any error makes the whole file incomplete: nothing may be sent to creators (G-e).
 */
export function validateWorkbook(wb: RawWorkbook): ParseResult {
  const errors: string[] = [];
  const creatorsSheet = findSheet(wb, "Creators", "creator");
  const invitationsSheet = findSheet(wb, "Invitations", "invit");
  if (!creatorsSheet) errors.push('Missing sheet "Creators".');
  if (!invitationsSheet) errors.push('Missing sheet "Invitations".');

  const checkCols = (s: NonNullable<ReturnType<typeof findSheet>>, cols: readonly string[], label: string) => {
    const have = new Set(headerMap(s.headers, TABLES.get(cols)!).values());
    for (const c of cols) if (!have.has(c)) errors.push(`Sheet "${label}" is missing required column "${c}".`);
  };
  if (creatorsSheet) checkCols(creatorsSheet, CREATOR_COLUMNS, "Creators");
  if (invitationsSheet) checkCols(invitationsSheet, INVITATION_COLUMNS, "Invitations");

  const creators: CreatorRow[] = [];
  const invitations: InvitationRow[] = [];
  const managerEmails = new Set<string>();

  // Collect manager emails early so a broken file can still be reported to someone.
  if (invitationsSheet) {
    for (const r of canon(invitationsSheet.rows, INVITATION_COLUMNS)) {
      const m = cellToString(r.manager_email).toLowerCase();
      if (m && emailSchema.safeParse(m).success) managerEmails.add(m);
    }
  }
  if (errors.length) return { ok: false, creators, invitations, errors, managerEmails: [...managerEmails] };

  const byId = new Map<string, CreatorRow>();
  canon(creatorsSheet!.rows, CREATOR_COLUMNS).forEach((r, i) => {
    const row = i + 2;
    const id = cellToString(r.creator_id).toUpperCase();
    const name = cellToString(r.name);
    const email = cellToString(r.email).toLowerCase();
    const std = toFee(r.standard_fee);
    const max = toFee(r.max_fee);
    if (!id) return void errors.push(`Creators row ${row}: missing creator_id.`);
    if (byId.has(id)) errors.push(`Creators row ${row}: duplicate creator_id ${id}.`);
    if (!email) errors.push(`Creator ${id} has no email address.`);
    else if (!emailSchema.safeParse(email).success) errors.push(`Creator ${id} has an invalid email "${email}".`);
    if (!name) errors.push(`Creator ${id} has no name.`);
    if (std === null || std <= 0) errors.push(`Creator ${id} has a missing or invalid standard_fee.`);
    if (max === null || max <= 0) errors.push(`Creator ${id} has a missing or invalid max_fee.`);
    if (std !== null && max !== null && std > max)
      errors.push(`Creator ${id}: standard_fee (${std}) is above max_fee (${max}).`);
    const c: CreatorRow = {
      creator_id: id,
      name,
      email,
      niche: cellToString(r.niche),
      standard_fee: std ?? 0,
      max_fee: max ?? 0,
    };
    byId.set(id, c);
    creators.push(c);
  });

  const seenInv = new Set<string>();
  canon(invitationsSheet!.rows, INVITATION_COLUMNS).forEach((r, i) => {
    const row = i + 2;
    const inv = cellToString(r.invite_id).toUpperCase();
    const cid = cellToString(r.creator_id).toUpperCase();
    const mgr = cellToString(r.manager_email).toLowerCase();
    const label = inv || `Invitations row ${row}`;
    if (!inv) errors.push(`Invitations row ${row}: missing invite_id.`);
    else if (!/^INV-[A-Z0-9-]+$/.test(inv)) errors.push(`${label}: invite_id must look like INV-001.`);
    if (inv && seenInv.has(inv)) errors.push(`${label}: duplicate invite_id.`);
    seenInv.add(inv);
    if (!cid) errors.push(`${label}: missing creator_id.`);
    else if (!byId.has(cid)) errors.push(`${label}: unknown creator ${cid} (not in the Creators sheet).`);
    if (!mgr) errors.push(`${label}: no manager_email.`);
    else if (!emailSchema.safeParse(mgr).success) errors.push(`${label}: invalid manager_email "${mgr}".`);
    for (const f of ["campaign", "deliverables", "post_deadline"] as const)
      if (!cellToString(r[f])) errors.push(`${label}: missing ${f}.`);
    invitations.push({
      invite_id: inv,
      creator_id: cid,
      campaign: cellToString(r.campaign),
      deliverables: cellToString(r.deliverables),
      post_deadline: cellToString(r.post_deadline),
      manager_email: mgr,
    });
  });
  if (invitations.length === 0) errors.push('Sheet "Invitations" has no rows.');

  return { ok: errors.length === 0, creators, invitations, errors, managerEmails: [...managerEmails] };
}
