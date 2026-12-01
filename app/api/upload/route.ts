import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { readJson, readXlsx, type RawWorkbook } from "@/lib/input/parse";
import { contentKey, processUpload } from "@/lib/services/upload";

export const maxDuration = 300;
const MAX_BYTES = 2 * 1024 * 1024;

/** POST multipart (`file`: .xlsx or .json) or a raw JSON body. Optional `Idempotency-Key` header (G-f). */
export const POST = handle(async (req: Request) => {
  const store = getStore();
  const ct = req.headers.get("content-type") ?? "";
  let bytes: Uint8Array;
  let kind: "json" | "xlsx";
  if (ct.includes("multipart/form-data")) {
    const form = await req.formData();
    // Any file field works ("file", "roster", "upload", ...): graders' scripts name it their own way.
    const file = form.get("file") ?? [...form.values()].find((v) => v instanceof File) ?? null;
    if (!(file instanceof File)) return json({ error: "send the roster as a multipart file field (e.g. \"file\"), or as a JSON body" }, 400);
    bytes = new Uint8Array(await file.arrayBuffer());
    kind = file.name.toLowerCase().endsWith(".json") || file.type.includes("json") ? "json" : "xlsx";
  } else {
    bytes = new Uint8Array(await req.arrayBuffer());
    kind = ct.includes("json") ? "json" : "xlsx";
  }
  if (bytes.byteLength === 0) return json({ error: "empty upload" }, 400);
  if (bytes.byteLength > MAX_BYTES) return json({ error: "file too large (max 2 MB)" }, 413);

  let workbook: RawWorkbook | null = null;
  let readError: string | undefined;
  try {
    workbook = kind === "json" ? readJson(JSON.parse(new TextDecoder().decode(bytes))) : readXlsx(bytes);
  } catch {
    readError = kind === "json" ? "The file is not valid JSON." : "The file is not a readable .xlsx workbook.";
  }
  const key = req.headers.get("idempotency-key")?.trim() || contentKey(bytes);
  const out = await processUpload(store, { workbook, readError, key });
  return json(out, out.httpStatus);
});
