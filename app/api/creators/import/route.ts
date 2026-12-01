import { getStore } from "@/lib/store";
import { handle, json } from "@/lib/http";
import { readXlsx } from "@/lib/input/parse";
import { importCreators } from "@/lib/services/creators";

const MAX_BYTES = 2 * 1024 * 1024;

/** Import creators from a spreadsheet (.xlsx or .csv): a marketplace export or your own list. */
export const POST = handle(async (req: Request) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: 'multipart field "file" is required' }, 400);
  if (file.size > MAX_BYTES) return json({ error: "file too large (max 2 MB)" }, 413);
  let wb;
  try {
    wb = readXlsx(new Uint8Array(await file.arrayBuffer())); // SheetJS reads .xlsx and .csv
  } catch {
    return json({ error: "The file is not a readable spreadsheet (.xlsx or .csv)." }, 400);
  }
  const out = await importCreators(getStore(), wb);
  return json(out, out.added ? 201 : 400);
});
