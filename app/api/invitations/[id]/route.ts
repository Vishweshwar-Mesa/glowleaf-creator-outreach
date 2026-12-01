import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { handle, isUuid, json } from "@/lib/http";

/** Everything about one invitation: emails (out), replies (in) and the audit trail. */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/invitations/[id]">) => {
  await connection();
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ error: "not found" }, 404);
  const store = getStore();
  const inv = await store.getInvitation(id);
  if (!inv) return json({ error: "not found" }, 404);
  const [emails, replies, events] = await Promise.all([
    store.listEmails({ invitation_id: id }),
    store.listReplies({ invitation_id: id }),
    store.listEvents({ invitation_id: id }),
  ]);
  return json({ invitation: inv, emails, replies, events });
});
