import { afterEach, describe, expect, it } from "vitest";
import { pickExamples, tokens } from "@/lib/labeler/examples";
import { userContent } from "@/lib/labeler/gemini";
import { addCorrection } from "@/lib/services/corrections";
import { setGemini } from "@/lib/services/cost";
import { correctionExamples } from "@/lib/services/feedback";
import { freshUpload, reply } from "./helpers";

describe("feedback loop: retrieve", () => {
  const pool = [
    { text: "I'm good, thanks", intent: "decline" as const },
    { text: "Would you need exclusivity with other skincare brands?", intent: "out_of_brief" as const },
    { text: "Count me in, sounds fun", intent: "accept" as const },
  ];
  it("finds the corrected reply that means the same thing", () => {
    expect(pickExamples("i'm good thank you", pool)[0]).toMatchObject({ intent: "decline" });
    expect(pickExamples("do you need exclusivity from other brands", pool)[0]).toMatchObject({ intent: "out_of_brief" });
  });
  it("returns nothing for an unrelated reply", () => expect(pickExamples("What is the posting deadline?", pool)).toEqual([]));
  it("stems simple word forms", () => expect(tokens("Exclusive posting")).toEqual(tokens("exclusivity posts")));
});

describe("feedback loop: store → apply", () => {
  afterEach(() => setGemini(undefined));

  it("a manager correction changes the next similar reply's outcome (offline labeler)", async () => {
    const { store } = await freshUpload();
    // "I'm good" is a polite no; the rules-only labeler can't tell and asks to clarify.
    expect((await reply(store, "INV-001", "I'm good, thanks")).status).toBe("CLARIFYING");
    await addCorrection(store, { invite_id: "INV-001", correct_status: "DECLINED", note: "'I'm good' means no" });
    expect(await correctionExamples(store)).toEqual([{ text: "I'm good, thanks", intent: "decline" }]);

    const r = await reply(store, "INV-002", "I'm good thanks!");
    expect(r).toMatchObject({ status: "DECLINED", labeler: "heuristic+fb" });
    expect((await store.listEvents()).some((e) => e.type === "feedback_applied")).toBe(true);
  });

  it("examples reach the model, still with no fees or rules (G-b)", async () => {
    const seen: unknown[] = [];
    setGemini(async (_k, text, ex) => {
      seen.push(userContent(text, ex));
      return { text: '{"intent":"decline","fee":null,"out_of_brief":false,"out_of_brief_topic":null}', inputTokens: 10, outputTokens: 5 };
    });
    const { store } = await freshUpload();
    await reply(store, "INV-001", "I'm good, thanks");
    await addCorrection(store, { invite_id: "INV-001", correct_status: "ESCALATED" });
    const r = await reply(store, "INV-002", "I'm good thanks");
    expect(r.labeler).toMatch(/\+fb1$/);
    const content = String(seen.at(-1));
    expect(content).toContain('<example intent="out_of_brief">');
    expect(content).not.toMatch(/14,?000|10,?000|max_fee|standard_fee/);
  });

  it("a correction that agrees with the label adds no example", async () => {
    const { store } = await freshUpload();
    await reply(store, "INV-001", "Yes, count me in");
    await addCorrection(store, { invite_id: "INV-001", correct_status: "CONFIRMED" });
    expect(await correctionExamples(store)).toEqual([]);
  });
});
