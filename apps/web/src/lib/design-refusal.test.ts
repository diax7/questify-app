import { describe, expect, it } from "vitest";
import { DEFAULT_LAYOUT } from "@questify/shared";
import type { DesignSaved } from "#src/lib/design-draft.ts";
import { refusalText } from "#src/lib/design-refusal.ts";
import { translatorFor } from "#src/lib/language.ts";

const t = translatorFor("en");
const say = (saved: DesignSaved) => refusalText(saved, "en", t);
const refusedBy = (status: number, code: string) => ({
  ok: false,
  status,
  body: { code, message: { ar: "السبب", en: `Because of ${code}` } },
});
const archived = refusedBy(409, "event_archived");

describe("what is said of a save that did not go through whole", () => {
  it("is nothing when everything was kept", () => {
    expect(say({ kept: { layout: DEFAULT_LAYOUT }, refused: [] })).toBeNull();
  });

  it("is the server's reason when nothing was kept", () => {
    const text = say({ kept: {}, refused: [{ part: "layout", result: archived }] });
    expect(text).toContain("Because of event_archived");
    expect(text).not.toContain("Layout");
  });

  it("names the page first when others were kept", () => {
    const kept = { branding: { accent: null } };
    expect(say({ kept, refused: [{ part: "layout", result: archived }] })).toMatch(
      /^.*Layout.*\. .*Because of event_archived/u,
    );
    const words = say({ kept, refused: [{ part: "texts", result: archived }] });
    expect(words).toContain(t("design.wordsFailed"));
  });

  it("is left to the page's frame when nobody is signed in any more", () => {
    const ended = refusedBy(401, "session_expired");
    expect(say({ kept: {}, refused: [{ part: "layout", result: ended }] })).toBeNull();
  });

  it("is said in the reader's language", () => {
    const saved: DesignSaved = { kept: {}, refused: [{ part: "layout", result: archived }] };
    expect(refusalText(saved, "ar", translatorFor("ar"))).toContain("السبب");
  });
});
