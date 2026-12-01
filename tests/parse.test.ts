import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { readJson, readXlsx, validateWorkbook } from "@/lib/input/parse";
import { sample } from "./fixtures";

describe("input validation (G-e)", () => {
  it("accepts the Mesa sample (JSON)", () => {
    const r = validateWorkbook(readJson(sample()));
    expect(r.errors).toEqual([]);
    expect(r.invitations[0]).toMatchObject({ invite_id: "INV-001", manager_email: "manager@example.com" });
  });
  it("matches sheet and column names case-insensitively and ignores extra columns", () => {
    const d = sample();
    const r = validateWorkbook(readJson({
      creators: d.Creators.map((c) => ({ ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k.toUpperCase(), v])), Instagram: "@x" })),
      INVITATIONS: d.Invitations,
    }));
    expect(r.ok).toBe(true);
  });
  it("reads xlsx with dates and numeric fees", () => {
    const d = sample();
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.Creators), "Creators");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.Invitations.map((i) => ({ ...i, post_deadline: new Date("2026-12-15T00:00:00Z") }))), "Invitations");
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    const r = validateWorkbook(readXlsx(buf));
    expect(r.errors).toEqual([]);
    expect(r.invitations[0].post_deadline).toBe("2026-12-15");
    expect(r.creators[0].max_fee).toBe(14000);
  });
  it("missing sheet", () => {
    const r = validateWorkbook(readJson({ Creators: sample().Creators }));
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/Missing sheet "Invitations"/);
    expect(r.managerEmails).toEqual([]);
  });
  it("missing required column", () => {
    const d = sample();
    const r = validateWorkbook(readJson({ ...d, Creators: d.Creators.map((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== "max_fee"))) }));
    expect(r.errors.join()).toMatch(/missing required column "max_fee"/);
  });
  it("unknown creator", () => {
    const d = sample();
    d.Invitations[0].creator_id = "C999";
    expect(validateWorkbook(readJson(d)).errors.join()).toMatch(/unknown creator C999/);
  });
  it("creator without email", () => {
    const d = sample();
    d.Creators[0].email = "";
    expect(validateWorkbook(readJson(d)).errors.join()).toMatch(/C001 has no email/);
  });
  it("invitation without manager email", () => {
    const d = sample();
    d.Invitations[1].manager_email = "";
    const r = validateWorkbook(readJson(d));
    expect(r.errors.join()).toMatch(/INV-002: no manager_email/);
    expect(r.managerEmails).toEqual(["manager@example.com"]);
  });
  it("standard above max is rejected", () => {
    const d = sample();
    d.Creators[0].standard_fee = 20000;
    expect(validateWorkbook(readJson(d)).ok).toBe(false);
  });
});

describe("template tolerance (unseen grader files)", () => {
  it("maps human headers and loose sheet names to the canonical columns", () => {
    const r = validateWorkbook(readJson({
      "Creator List": [{ "Creator ID": "C1", Name: "Riya", "Email ID": "riya@example.com", Niche: "Skin", "Standard Fee (₹)": "₹10,000", "Max Approved Fee": 14000 }],
      "Campaign Invitations": [{ "Invite ID": "INV-001", "Creator ID": "C1", "Campaign & Product": "Glow Serum", Deliverables: "1 Reel", "Posting Deadline": "2026-12-15", "Brand Manager Email": "manager@example.com" }],
    }));
    expect(r.errors).toEqual([]);
    expect(r.creators[0]).toMatchObject({ creator_id: "C1", standard_fee: 10000, max_fee: 14000 });
    expect(r.invitations[0]).toMatchObject({ invite_id: "INV-001", campaign: "Glow Serum", post_deadline: "2026-12-15", manager_email: "manager@example.com" });
  });
  it("still reports a genuinely missing column", () => {
    const r = validateWorkbook(readJson({ Creators: [{ creator_id: "C1", name: "R", email: "r@example.com", niche: "", standard_fee: 1, max_fee: 2 }], Invitations: [{ invite_id: "INV-1", creator_id: "C1", campaign: "x", deliverables: "y", post_deadline: "2026-12-01" }] }));
    expect(r.errors.join()).toMatch(/manager_email/);
  });
});
