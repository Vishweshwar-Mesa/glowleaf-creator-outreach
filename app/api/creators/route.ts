import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { addCreator, creatorBank } from "@/lib/services/creators";

export const GET = handle(async () => {
  await connection();
  return json({ creators: await creatorBank(getStore()) });
});

/** Add one creator to the bank (or update the one with the same email). */
export const POST = handle(async (req: Request) => {
  const out = await addCreator(getStore(), await req.json().catch(() => ({})));
  return out.ok ? json(out, 201) : json({ errors: out.errors }, 400);
});
