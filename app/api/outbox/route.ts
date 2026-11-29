import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";

export const GET = handle(async (req: Request) => {
  await connection();
  const u = new URL(req.url);
  const emails = await getStore().listEmails({
    invite_id: u.searchParams.get("invite_id")?.toUpperCase() || undefined,
    to: u.searchParams.get("to") || undefined,
    upload_id: u.searchParams.get("upload_id") || undefined,
  });
  return json({ count: emails.length, emails });
});
