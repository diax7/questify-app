import { DEFAULT_TERMS, MESSAGES, NO_OVERRIDES, createTranslator } from "@questify/shared";
import type { MemberMap, MemberMapPin, MemberSession, MemberSponsor } from "@questify/shared";
import { describe, expect, it } from "vitest";
import type { Quest } from "#src/event/quests-api.ts";
import { lookupOf } from "#src/event/sponsors.ts";
import { withWords } from "#src/i18n/words.ts";
import {
  boothOn,
  disagrees,
  firstChoice,
  mapWith,
  namedPlaces,
  nextPlaced,
  pinned,
  questsAt,
  questsOfSponsor,
  sessionsAt,
  spotsOf,
  whereIs,
  type Told,
} from "#src/places/spots.ts";
import { aList, aQuest, aStage } from "#src/testing/quests.ts";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const translate = createTranslator(MESSAGES, NO_OVERRIDES);
const words = (language: "ar" | "en") =>
  withWords((key, params) => translate(key, language, params), DEFAULT_TERMS, language);
const told = (quests: readonly Quest[], language: "ar" | "en" = "en"): Told => ({
  t: words(language),
  language,
  sponsors: [],
  next: quests[0] ?? null,
  trail: {
    view: { ...aList(aStage("Night", [...quests])), upNextId: quests[0]?.id ?? null },
    speech: {
      t: words(language),
      language,
      timeZone: "Asia/Riyadh",
      terms: DEFAULT_TERMS,
      live: [],
      now: NOW,
    },
  },
});

const pin = (id: string, over: Partial<MemberMapPin> = {}): MemberMapPin => ({
  id,
  kind: "section",
  amenity: null,
  x: 100,
  y: 200,
  name: { ar: `ا ${id}`, en: id },
  details: null,
  quest: null,
  ...over,
});
type State = NonNullable<MemberMapPin["quest"]>["state"];
const questPin = (quest: Quest, state: State = "open") =>
  pin(`pin of ${quest.id}`, {
    kind: "quest",
    name: null,
    quest: { id: quest.id, title: { ar: "على الخريطة", en: "On the map" }, points: 30, state },
  });
const show = (pins: MemberMapPin[], given: Told, here: string | null = null) => {
  const map: MemberMap = { id: "m", name: { ar: "السوق", en: "Souk" }, pins };
  const at = here === null ? null : { pinId: here, at: "2026-12-24T10:00:00Z" };
  return spotsOf(map, { maps: [map], here: at }, given);
};

const falcon = aQuest("Falcon", { points: 60, placeName: { ar: "الخيمة", en: "Falcon tent" } });
const coffee = aQuest("Coffee", { points: 20, state: "done", done: 1, earned: 20 });

describe("what a pin shows", () => {
  it("says of a quest what the trail says, and the next stop is marked", () => {
    const [spot] = show([questPin(falcon)], told([falcon]));
    expect(spot).toMatchObject({
      kind: "quest",
      name: "Falcon",
      next: true,
      place: "Falcon tent",
      quest: { free: true, view: { look: "open", points: "\u2066+60\u2069" } },
    });
  });

  it("uses the map's own word for a quest the list does not hold, or before there is a list", () => {
    for (const given of [told([coffee]), { ...told([]), trail: null }]) {
      const [spot] = show([questPin(falcon)], given);
      expect(spot).toMatchObject({
        name: "On the map",
        next: false,
        quest: { view: { look: "open", points: "\u2066+30\u2069" } },
      });
    }
    const [shut] = show([questPin(falcon, "locked")], { ...told([]), trail: null });
    expect(shut?.quest).toMatchObject({ free: false, view: { look: "shut", points: null } });
  });

  it("burns as on the trail, from the first time a quest was done; without the list as the map says", () => {
    const again = aQuest("Again", { repeatCap: 3, done: 1 });
    const pins = [questPin(falcon), questPin(again), questPin(coffee, "done")];
    const lit = (given: Told) => show(pins, given).map(({ quest }) => quest?.view.lit);
    expect(lit(told([falcon, again, coffee]))).toEqual([false, true, true]);
    expect(lit({ ...told([]), trail: null })).toEqual([false, false, true]);
  });

  it("stands in the order of the trail, then the places, then the services", () => {
    const pins = [
      pin("wc", { kind: "amenity", amenity: "toilets", name: null }),
      pin("Gate"),
      questPin(coffee),
      questPin(falcon),
    ];
    expect(show(pins, told([falcon, coffee])).map(({ name }) => name)).toEqual([
      "Falcon",
      "Coffee",
      "Gate",
      "Toilets",
    ]);
  });

  it("stands with what can be played first, then what waits, is locked, done and over", () => {
    const over = aQuest("Over", { state: "closed" });
    const locked = aQuest("Locked", { state: "locked" });
    const waiting = aQuest("Waiting", { waiting: 1 });
    const open = aQuest("Open");
    const trail = [over, coffee, locked, waiting, open, falcon];
    const spots = show(
      trail.map((quest) => questPin(quest)),
      { ...told(trail), next: falcon },
    );
    expect(spots.map(({ name }) => name)).toEqual([
      "Falcon",
      "Open",
      "Waiting",
      "Locked",
      "Coffee",
      "Over",
    ]);
  });

  it("marks the place the next stop is at, in either language", () => {
    const pins = [pin("falcon  tent"), pin("Gate"), questPin(falcon)];
    const goals = show(pins, told([falcon])).filter(({ goal }) => goal);
    expect(goals.map(({ id }) => id)).toEqual(["falcon  tent"]);
    expect(show(pins, { ...told([falcon]), next: null }).some(({ goal }) => goal)).toBe(false);
  });

  it("is not there for a quest that is over, unless the player was scanned there last", () => {
    const over = aQuest("Over", { state: "closed" });
    const pins = [questPin(over, "closed"), questPin(coffee, "done"), questPin(falcon)];
    const names = (given: Told, here: string | null = null) =>
      pinned(show(pins, given, here)).map(({ name }) => name);
    const given = told([falcon, coffee, over]);
    expect(names(given)).toEqual(["Falcon", "Coffee"]);
    expect(names(given, "pin of Over")).toEqual(["Falcon", "Coffee", "Over"]);
    // The map alone knows it as well, before there is a list.
    expect(names({ ...given, trail: null })).toHaveLength(2);
  });

  it("wears the picture of its service, the prize desk's, its sponsor's logo or a plain sign", () => {
    const sponsor: MemberSponsor = {
      id: "s",
      name: { ar: "سبعة مصابيح", en: "Seven Lamps" },
      tier: "gold",
      booth: "A3",
      logo: null,
      banner: null,
    };
    const pins = [
      pin("Prize desk", { kind: "booth" }),
      pin("seven  lamps ", { kind: "booth" }),
      pin("Stall", { kind: "booth" }),
      pin("Gate"),
      pin("p", { kind: "amenity", amenity: "prayer" }),
    ];
    const spots = show(pins, { ...told([]), sponsors: [sponsor] });
    expect(spots.map(({ face, desk }) => [desk, face])).toEqual([
      [true, { art: "place-prizes" }],
      [false, { sponsor }],
      [false, { icon: "storefront-outline" }],
      [false, { icon: "flag-outline" }],
      [false, { art: "amenity-prayer" }],
    ]);
  });
});

describe("which pin is lifted at first", () => {
  const pins = [pin("Gate"), questPin(coffee), questPin(falcon)];
  it("is where the player is, else none: the next stop is marked by itself", () => {
    const given = told([falcon, coffee]);
    expect(firstChoice(show(pins, given, "Gate"))?.name).toBe("Gate");
    expect(firstChoice(show(pins, given))).toBeUndefined();
  });
});

const nextOf = (quests: Quest[], pins: MemberMapPin[] = []) => {
  // The server names the first that is open.
  const upNextId = quests.find(({ state }) => state === "open")?.id ?? null;
  const view = { ...aList(aStage("Night", quests)), upNextId };
  const maps = [{ id: "m", name: { ar: "السوق", en: "Souk" }, pins }];
  return nextPlaced({ maps, here: null }, view)?.id ?? null;
};

describe("the next stop as the map tells it", () => {
  const nowhere = aQuest("Nowhere");
  it("is the one of the trail when it has a pin or a place in words", () => {
    expect(nextOf([falcon, nowhere])).toBe(falcon.id);
    expect(nextOf([nowhere, falcon], [questPin(nowhere)])).toBe(nowhere.id);
  });

  it("is somewhere to walk to: the place in words, else the map with its pin", () => {
    const data = {
      maps: [
        { id: "m", name: { ar: "السوق", en: "Souk" }, pins: [pin("Gate")] },
        { id: "p", name: { ar: "المواقف", en: "Parking" }, pins: [questPin(nowhere)] },
      ],
      here: null,
    };
    expect(mapWith(data, nowhere)?.id).toBe("p");
    expect(whereIs(nowhere, data, "ar")).toBe("المواقف");
    expect(whereIs(falcon, data, "en")).toBe("Falcon tent");
    expect(whereIs(coffee, data, "en")).toBe("");
  });

  it("is the first that can be played somewhere when that one is nowhere", () => {
    const locked = aQuest("Locked", { state: "locked", placeName: { ar: null, en: "Gate" } });
    expect(nextOf([nowhere, locked, coffee, falcon])).toBe(falcon.id);
  });

  it("is none when all is done, or nothing has a place", () => {
    expect(nextOf([coffee], [questPin(coffee, "done")])).toBeNull();
    expect(nextOf([nowhere, aQuest("Other")])).toBeNull();
    expect(nextOf([])).toBeNull();
  });
});

const session = (id: string, startsAt: string, endsAt: string, place = "Sky deck") =>
  ({ id, startsAt, endsAt, place: { ar: null, en: place } }) as MemberSession;
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

describe("what is at a place", () => {
  it("finds the quests that name it, however the name was typed", () => {
    expect(questsAt(" falcon  TENT", told([falcon, coffee])).map(({ id }) => id)).toEqual([
      falcon.id,
    ]);
    expect(questsAt("الخيمة", told([falcon], "ar"))).toHaveLength(1);
    expect(questsAt("", told([coffee]))).toEqual([]);
  });

  it("names every place of the trail once when there is no map", () => {
    const again = aQuest("Again", { placeName: { ar: null, en: "falcon tent " } });
    expect(namedPlaces(told([falcon, coffee, again]))).toEqual(["Falcon tent"]);
    expect(namedPlaces({ language: "en", trail: null })).toEqual([]);
  });

  it("finds the sessions of the day that have not ended", () => {
    const sessions = [
      session("past", "2026-12-24T08:00:00Z", "2026-12-24T09:00:00Z"),
      session("now", "2026-12-24T11:30:00Z", "2026-12-24T12:30:00Z"),
      session("tonight", "2026-12-24T17:00:00Z", "2026-12-24T18:00:00Z"),
      session("elsewhere", "2026-12-24T17:00:00Z", "2026-12-24T18:00:00Z", "Gate"),
      session("tomorrow", "2026-12-25T17:00:00Z", "2026-12-25T18:00:00Z"),
    ];
    const at = sessionsAt("sky deck", sessions, { now: NOW, language: "ar", dayOf });
    expect(at.map(({ id }) => id)).toEqual(["now", "tonight"]);
  });
});

const withPin = (quest: Quest, state: "done" | "open" | "locked") => ({
  maps: [{ id: "m", name: { ar: "السوق", en: "Souk" }, pins: [questPin(quest, state)] }],
  here: null,
});

describe("whether the list of quests is older than the map", () => {
  it("is when a quest has opened, shut or been done since", () => {
    const list = aList(aStage("Night", [falcon]));
    expect(disagrees(withPin(falcon, "open"), list)).toBe(false);
    expect(disagrees(withPin(falcon, "locked"), list)).toBe(true);
    expect(disagrees(withPin(falcon, "done"), list)).toBe(true);
    expect(disagrees(withPin(coffee, "locked"), list)).toBe(false);
  });
});

describe("a sponsor's own page", () => {
  const sponsor = { name: { ar: "قهوة", en: "Seven Lamps" }, booth: "A3" };
  const onMap = (...pins: MemberMapPin[]) =>
    boothOn({ maps: [{ id: "m", name: { ar: "", en: "" }, pins }], here: null }, sponsor);

  const by = (kind: "quest" | "category", targetId: string) =>
    lookupOf({
      sponsors: [{ id: "s", tier: "gold", ...sponsor }],
      tags: [{ kind, targetId, sponsorId: "s" }],
    });

  it("finds the booth by the sponsor's name, in either language", () => {
    const named = pin("theirs", { name: { ar: "", en: " seven  lamps " } });
    expect(onMap(pin("A3"), named)).toEqual({ map: "m", pin: "theirs" });
  });

  it("finds it by the booth's own name while only one pin holds it", () => {
    const booth = pin("b", { name: { ar: "جناح A3", en: "Booth A3" } });
    const other = pin("c", { name: { ar: "جناح A30", en: "Booth A30" } });
    expect(onMap(other, booth)).toEqual({ map: "m", pin: "b" });
    expect(onMap(booth, pin("d", { name: { ar: "", en: "A3 lounge" } }))).toBeNull();
    expect(onMap(other)).toBeNull();
  });

  it("never takes a quest for the booth", () => {
    const quest = questPin(aQuest("q1"));
    expect(onMap({ ...quest, name: sponsor.name })).toBeNull();
  });

  it("shows the quests it presents, alone or with their whole stage, in the order of the trail", () => {
    const own = [aQuest("q1"), aQuest("q2"), aQuest("q3")];
    const given = told(own).trail;
    if (given === null) throw new Error("no trail");
    const [stage] = given.view.categories;
    const ids = (lookup: ReturnType<typeof lookupOf>, who = "s") =>
      questsOfSponsor(who, lookup, given).map(({ id }) => id);
    expect(ids(by("quest", "q2"))).toEqual(["q2"]);
    expect(ids(by("category", stage?.id ?? ""))).toEqual(["q1", "q2", "q3"]);
    expect(ids(by("quest", "q2"), "another")).toEqual([]);
  });
});
