import { z } from "zod";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { handleReply } from "@/lib/services/replies";

export const maxDuration = 300;

const Body = z.object({
  invite_id: z.string().max(64).optional(),
  subject: z.string().max(500).optional(),
  from: z.string().max(320).optional(),
  body: z.string().max(20000),
  message_id: z.string().max(500).optional(),
});

/** A creator reply. Also usable as an inbound-email webhook target ({from, subject, text|body}). */
export const POST = handle(async (req: Request) => {
  const raw = await req.json().catch(() => null);
  const normalized = raw && typeof raw === "object" && !("body" in raw) && "text" in raw ? { ...raw, body: raw.text } : raw;
  const parsed = Body.safeParse(normalized);
  if (!parsed.success) return json({ error: "invalid body", issues: parsed.error.issues }, 400);
  const out = await handleReply(getStore(), parsed.data);
  return json(out, out.httpStatus);
});
