import { describe, expect, it } from "vitest";
import {
  EVENT_STYLES,
  applyStyle,
  matchingStyle,
  type EventStyle,
  type Styled,
} from "#src/design/styles";
import { MESSAGES } from "#src/i18n/messages";
import { DEFAULT_LAYOUT, readEventLayout, sameLayout } from "#src/layout/layout";
import { DEFAULT_LOOKS } from "#src/layout/looks";
import { LAYOUT_PRESETS } from "#src/layout/presets";
import { validateLayoutRequest } from "#src/layout/validate";

const PLAIN: Styled = { accent: null, icon: "coin", layout: DEFAULT_LAYOUT };
const style = (id: EventStyle["id"]) => EVENT_STYLES.find((entry) => entry.id === id)!;

const card = {
  id: "aaaaaa11",
  kind: "text",
  title: { ar: "", en: "" },
  body: { ar: "", en: "Doors open at nine" },
} as const;

/** An event whose organizer wrote words, added a card, and picked a grid for Quests. */
const OWN: Styled = {
  accent: "rose",
  icon: "crownCoin",
  layout: readEventLayout({
    home: { order: ["card:aaaaaa11", ...DEFAULT_LAYOUT.home.order], hidden: ["ranking"] },
    content: { cards: [card], about: { ar: "", en: "Welcome" } },
    looks: { ...DEFAULT_LOOKS, quests: "grid", shop: "grid" },
  }),
};

describe("the ready styles", () => {
  it("each have an id of their own, a name in both languages and an arrangement the team offers", () => {
    expect(new Set(EVENT_STYLES.map((entry) => entry.id)).size).toBe(EVENT_STYLES.length);
    const presets = LAYOUT_PRESETS.map((preset) => preset.id);
    for (const entry of EVENT_STYLES) {
      expect(MESSAGES[`design.style.${entry.id}`].ar, entry.id).not.toBe("");
      expect(MESSAGES[`design.style.${entry.id}`].en, entry.id).not.toBe("");
      expect(presets, entry.id).toContain(entry.preset);
    }
  });

  it("are told apart at a glance: no two share a colour or a coin", () => {
    expect(new Set(EVENT_STYLES.map((entry) => entry.accent)).size).toBe(EVENT_STYLES.length);
    expect(new Set(EVENT_STYLES.map((entry) => entry.icon)).size).toBe(EVENT_STYLES.length);
  });

  it.each(EVENT_STYLES.map((entry) => [entry.id, entry] as const))(
    "%s gives a layout the server accepts, from a new event and from one with the organizer's own words",
    (_id, entry) => {
      for (const start of [PLAIN, OWN]) {
        const styled = applyStyle(start, entry);
        const checked = validateLayoutRequest(styled.layout);
        expect(checked.ok && sameLayout(checked.value.layout, styled.layout)).toBe(true);
      }
    },
  );

  it("start a new event on the first one, the look every event has without a choice", () => {
    expect(applyStyle(PLAIN, style("lantern"))).toEqual(PLAIN);
    expect(matchingStyle(PLAIN)?.id).toBe("lantern");
  });
});

describe("a press on a style", () => {
  it("sets the colour, the coin, the arrangement, the ranking and the celebration", () => {
    const race = applyStyle(PLAIN, style("race"));
    expect(race.accent).toBe("ember");
    expect(race.icon).toBe("star");
    expect(race.layout.looks.ranking).toEqual({ layout: "podium", scores: "shown" });
    expect(race.layout.looks.celebration).toBe("festive");
    expect(race.layout.home.order.slice(0, 4)).toEqual(["ranking", "live", "streak", "featured"]);
    const calm = applyStyle(PLAIN, style("calm"));
    expect(calm.layout.looks.ranking.scores).toBe("rank_only");
    expect(calm.layout.looks.celebration).toBe("calm");
  });

  it("keeps the organizer's cards and words, and how Quests and the shop are drawn", () => {
    for (const entry of EVENT_STYLES) {
      const styled = applyStyle(OWN, entry);
      expect(styled.layout.content, entry.id).toEqual(OWN.layout.content);
      expect(styled.layout.home.order, entry.id).toContain("card:aaaaaa11");
      expect(styled.layout.home.hidden, entry.id).not.toContain("card:aaaaaa11");
      expect(styled.layout.looks.quests, entry.id).toBe("grid");
      expect(styled.layout.looks.shop, entry.id).toBe("grid");
    }
  });

  it("never hides the Rewards tab or the sponsors, which a new event only gets later", () => {
    for (const entry of EVENT_STYLES) {
      const styled = applyStyle(PLAIN, entry);
      expect(styled.layout.bar.hidden, entry.id).not.toContain("rewards");
      expect(styled.layout.home.hidden, entry.id).not.toContain("sponsors");
    }
    // The quiet arrangement still takes its other blocks off Home.
    const { hidden } = applyStyle(PLAIN, style("calm")).layout.home;
    expect(hidden).toEqual([...DEFAULT_LAYOUT.home.hidden, "streak", "live"]);
  });
});

describe("which style an event's look is", () => {
  it("is the one last pressed, whatever its organizer wrote", () => {
    for (const entry of EVENT_STYLES) {
      expect(matchingStyle(applyStyle(OWN, entry))?.id, entry.id).toBe(entry.id);
    }
  });

  it("is none once anything a style sets was changed by hand", () => {
    const race = applyStyle(PLAIN, style("race"));
    const looks = race.layout.looks;
    const changed: readonly Styled[] = [
      { ...race, accent: "sky" },
      { ...race, icon: "gem" },
      { ...race, layout: { ...race.layout, looks: { ...looks, celebration: "calm" } } },
      {
        ...race,
        layout: { ...race.layout, home: { ...race.layout.home, hidden: ["streak", "podium"] } },
      },
    ];
    for (const each of changed) {
      expect(matchingStyle(each)).toBeNull();
    }
  });
});
