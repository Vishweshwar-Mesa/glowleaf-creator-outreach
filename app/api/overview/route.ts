import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { overview } from "@/lib/services/overview";
import { runTick } from "@/lib/services/tick";

export const GET = handle(async () => {
  await connection();
  const store = getStore();
  await runTick(store, {}); // lazy tick, like /api/status
  return json(await overview(store));
});
