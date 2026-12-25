import type { City, ForYouEvent } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { boardOf, type BoardPart } from "#src/explore/board.ts";
import type { ListedEvent } from "#src/explore/public-events.ts";

const RIYADH: City = { id: "riyadh", name: { ar: "الرياض", en: "Riyadh" } };
const JEDDAH: City = { id: "jeddah", name: { ar: "جدة", en: "Jeddah" } };

const listed = (id: string, banner: string | null = null): ListedEvent => ({
  id,
  joinCode: id.toUpperCase(),
  name: { ar: null, en: id },
  venue: { ar: null, en: null },
  timezone: "Asia/Riyadh",
  startsAt: "2027-01-02T13:00:00.000Z",
  endsAt: "2027-01-04T20:00:00.000Z",
  statusNow: "scheduled",
  banner,
});
const suited = (id: string, city: City | null): ForYouEvent => ({
  id,
  joinCode: id.toUpperCase(),
  name: { ar: null, en: id },
  venue: { ar: null, en: null },
  kind: "in_person",
  timezone: "Asia/Riyadh",
  startsAt: "2027-01-02T13:00:00.000Z",
  endsAt: "2027-01-04T20:00:00.000Z",
  statusNow: "scheduled",
  city: city === null ? null : city.name,
  interests: [],
});
const shape = (parts: readonly BoardPart[]) =>
  parts.map(({ kind, events }) => [kind, events.map(({ id }) => id)]);

describe("the board of Explore", () => {
  it("shows the player's own city first, then what suits them, then the rest, each event once", () => {
    const board = boardOf({
      listed: [listed("a"), listed("b"), listed("c")],
      suited: [suited("c", JEDDAH), suited("b", RIYADH)],
      city: RIYADH,
    });
    expect(shape(board)).toEqual([
      ["city", ["b"]],
      ["suited", ["c"]],
      ["all", ["a"]],
    ]);
  });

  it("is one list for somebody who chose no city and has no suggestions", () => {
    const board = boardOf({ listed: [listed("a"), listed("b")], suited: [], city: null });
    expect(shape(board)).toEqual([["all", ["a", "b"]]]);
  });

  it("does not take an event without a city for one in the player's", () => {
    const board = boardOf({ listed: [], suited: [suited("a", null)], city: RIYADH });
    expect(shape(board)).toEqual([["suited", ["a"]]]);
    expect(shape(boardOf({ listed: [], suited: [suited("a", null)], city: null }))).toEqual([
      ["suited", ["a"]],
    ]);
  });

  it("gives a suggestion the picture the public list knows of", () => {
    const [part] = boardOf({
      listed: [listed("a", "/v1/public/events/A/images/banner")],
      suited: [suited("a", RIYADH), suited("b", RIYADH)],
      city: RIYADH,
    });
    expect(part?.events.map(({ banner }) => banner)).toEqual([
      "/v1/public/events/A/images/banner",
      null,
    ]);
  });

  it("has no parts while nothing is on", () => {
    expect(boardOf({ listed: [], suited: [], city: RIYADH })).toEqual([]);
  });
});
