import { connection } from "next/server";
import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { buildStatus } from "@/lib/services/status";
import { runTick } from "@/lib/services/tick";

/** Lazy tick: due timers run whenever anyone looks (ADR 0003). */
export const GET = handle(async () => {
  await connection();
  const store = getStore();
  await runTick(store, {});
  return json(await buildStatus(store));
});
