import { readFile } from "node:fs/promises";
import path from "node:path";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = { title: "Guide · Glowleaf Creator Outreach" };

/** Tiny Markdown renderer for the guide: headings, lists (2 levels), bold, code, paragraphs. */
function inline(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, i) =>
    p.startsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : p.startsWith("`") ? <code key={i} className="rounded bg-muted px-1 py-px font-mono text-[0.8em] font-normal">{p.slice(1, -1)}</code> : p,
  );
}

function render(md: string) {
  const out: React.ReactNode[] = [];
  let list: { text: string; sub: string[]; ordered: boolean }[] = [];
  const flush = () => {
    if (!list.length) return;
    const Tag = list[0].ordered ? "ol" : "ul";
    out.push(
      <Tag key={out.length} className={`my-2 space-y-1.5 pl-5 ${list[0].ordered ? "list-decimal" : "list-disc"}`}>
        {list.map((li, i) => (
          <li key={i}>
            {inline(li.text)}
            {li.sub.length > 0 && <ul className="mt-1 list-[circle] space-y-1 pl-5 text-muted-foreground">{li.sub.map((s, j) => <li key={j}>{inline(s)}</li>)}</ul>}
          </li>
        ))}
      </Tag>,
    );
    list = [];
  };
  for (const line of md.split("\n")) {
    const sub = /^ {2,}- (.*)/.exec(line);
    const item = /^(-|\d+\.) (.*)/.exec(line);
    if (sub && list.length) list[list.length - 1].sub.push(sub[1]);
    else if (item) list.push({ text: item[2], sub: [], ordered: item[1] !== "-" });
    else {
      flush();
      if (line.startsWith("# ")) out.push(<h1 key={out.length} className="font-display text-3xl font-semibold sm:text-4xl">{inline(line.slice(2))}</h1>);
      else if (line.startsWith("## ")) out.push(<h2 key={out.length} className="mt-6 font-display text-2xl font-semibold">{inline(line.slice(3))}</h2>);
      else if (line.trim()) out.push(<p key={out.length} className="my-2 text-muted-foreground">{inline(line)}</p>);
    }
  }
  flush();
  return out;
}

/** Read once at build time: the guide is part of the deployed code. */
async function loadGuide() {
  "use cache";
  return readFile(path.join(process.cwd(), "docs", "USER_GUIDE.md"), "utf8");
}

export default async function GuidePage() {
  const md = await loadGuide();
  return (
    <Card className="mx-auto max-w-3xl">
      <CardContent className="py-6 text-sm leading-relaxed sm:px-8">{render(md)}</CardContent>
    </Card>
  );
}
