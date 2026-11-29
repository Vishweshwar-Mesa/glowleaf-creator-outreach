import { readJson } from "@/lib/input/parse";
import { MemoryStore } from "@/lib/store/memory";
import { setStore } from "@/lib/store";
import { contentKey, processUpload } from "@/lib/services/upload";
import { handleReply } from "@/lib/services/replies";
import { runTick } from "@/lib/services/tick";
import { sample } from "./fixtures";

export async function freshUpload(data: unknown = sample()) {
  const store = new MemoryStore();
  setStore(store);
  const up = await processUpload(store, { workbook: readJson(data), key: contentKey(JSON.stringify(data)) });
  return { store, up };
}

export const reply = (store: MemoryStore, invite_id: string, body: string) =>
  handleReply(store, { invite_id, body }, { sleep: async () => {} });

export const tick = (store: MemoryStore, advanceMinutes = 0) => runTick(store, { advanceMinutes });
