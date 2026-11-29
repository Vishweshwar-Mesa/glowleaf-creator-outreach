import { z } from "zod";

/** The ONLY thing the LLM may produce. It contains no decision and no fee limit. */
export const LabelSchema = z
  .object({
    intent: z.enum(["accept", "decline", "fee_request", "opt_out", "out_of_brief", "question", "unclear"]),
    fee: z.number().int().positive().max(100_000_000).nullable(),
    out_of_brief: z.boolean(),
    out_of_brief_topic: z.enum(["exclusivity", "ad_reuse", "other"]).nullable(),
  })
  .strict();

export type Label = z.infer<typeof LabelSchema>;

export type LabelResult =
  | { ok: true; label: Label; labeler: string }
  | { ok: false; error: string; labeler: string };

export function parseLabel(raw: unknown, labeler: string): LabelResult {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch {
      return { ok: false, error: "label_not_json", labeler };
    }
  }
  const r = LabelSchema.safeParse(value);
  return r.success ? { ok: true, label: r.data, labeler } : { ok: false, error: "label_schema_invalid", labeler };
}
