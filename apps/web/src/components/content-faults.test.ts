import { EMPTY_CONTENT, type HomeContent, type HomeKey, type InfoSection } from "@questify/shared";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { FieldFault } from "#src/components/FieldFault.tsx";
import { HomeContentEditor } from "#src/components/HomeContentEditor.tsx";
import { ImageScope } from "#src/components/ImageField.tsx";
import { InfoContentEditor } from "#src/components/InfoContentEditor.tsx";
import {
  contentFault,
  emptyContact,
  emptyLink,
  emptyPart,
  emptySlide,
  newCountdownCard,
} from "#src/lib/home-content-editor.ts";

const WRONG = "Put this right";
/** What a text says itself while it is written in neither language. */
const NEITHER = "Write it in Arabic or English.";
const words = (en: string) => ({ ar: "", en });
const slide = { ...emptySlide(), title: words("Hi") };
const link = { ...emptyLink(), label: words("Go") };

/** What the check says of some content, as the page hands it to the editor that holds it. */
function faultIn(content: HomeContent): FieldFault {
  const fault = contentFault(content);
  if (fault === null) throw new Error("the content is in order");
  return { entry: fault.entry, field: fault.field, text: WRONG };
}

const context = { language: "en", zone: "Asia/Riyadh", quests: [], rewards: [] } as const;
const home = (blockKey: HomeKey, content: HomeContent, fault: FieldFault | null) =>
  renderToString(
    // Inside an event on a server that stores pictures: elsewhere there is no picture field to say anything under.
    createElement(ImageScope, {
      organizerId: "organizer-1",
      eventId: "event-1",
      photos: true,
      children: createElement(HomeContentEditor, {
        blockKey,
        content,
        context,
        fault,
        onChange: () => undefined,
      }),
    }),
  );
const info = (section: InfoSection, content: HomeContent, fault: FieldFault | null) =>
  renderToString(
    createElement(InfoContentEditor, {
      language: "en",
      section,
      content,
      fault,
      onChange: () => undefined,
    }),
  );
const count = (html: string, part: string) => html.split(part).length - 1;
/** The entries of a list, each as its own piece of the page. */
const entries = (html: string) => html.split("<section").slice(1);

describe("what is wrong with an organizer's words", () => {
  it.each([
    ["the second slide", NEITHER, "banner", { banner: [slide, emptySlide()] }],
    ["the second link", NEITHER, "quickLinks", { quickLinks: [link, emptyLink()] }],
    [
      "a link's address",
      WRONG,
      "quickLinks",
      { quickLinks: [link, { ...link, action: { type: "link", url: "" } }] },
    ],
    [
      "a slide's quest",
      WRONG,
      "banner",
      { banner: [slide, { ...slide, action: { type: "quest", questId: "" } }] },
    ],
    [
      "the picture of a part of the page",
      WRONG,
      "page",
      {
        page: {
          title: words("Rules"),
          blocks: [{ kind: "text", text: words("No bags") }, emptyPart("image")],
        },
      },
    ],
  ] as const)("is said once, under its field, in %s", (_name, says, block, parts) => {
    const content: HomeContent = { ...EMPTY_CONTENT, ...(parts as Partial<HomeContent>) };
    const [first = "", second = ""] = entries(home(block, content, faultIn(content)));
    expect(count(second, says)).toBe(1);
    expect(second).toContain('aria-invalid="true"');
    expect(first).not.toContain(says);
    expect(first).not.toContain("aria-invalid");
  });

  it("is said in an editor that holds no list too", () => {
    const card = { ...newCountdownCard("abcd1234", ""), label: words("Doors") };
    const counted: HomeContent = { ...EMPTY_CONTENT, cards: [card] };
    expect(count(home("card:abcd1234", counted, faultIn(counted)), WRONG)).toBe(1);
    const featured: HomeContent = { ...EMPTY_CONTENT, featured: { kind: "quest", id: "" } };
    expect(count(home("featured", featured, faultIn(featured)), WRONG)).toBe(1);
    const titleless: HomeContent = {
      ...EMPTY_CONTENT,
      page: { title: words(""), blocks: [{ kind: "text", text: words("No bags") }] },
    };
    expect(count(home("page", titleless, faultIn(titleless)), NEITHER)).toBe(1);
  });

  it("is said in the sections of the info page", () => {
    const contacts: HomeContent = {
      ...EMPTY_CONTENT,
      contacts: [{ ...emptyContact(), label: words("Desk"), value: "tel:1" }],
    };
    expect(count(info("contacts", contacts, faultIn(contacts)), WRONG)).toBe(1);
  });

  it("is nowhere while everything is in order", () => {
    const content: HomeContent = { ...EMPTY_CONTENT, banner: [slide], quickLinks: [link] };
    for (const html of [home("banner", content, null), home("quickLinks", content, null)]) {
      expect(html).not.toContain("aria-invalid");
    }
  });
});
