import { describe, expect, it } from "vitest";
import type { EventClock } from "#src/lib/agenda-day.ts";
import { readRows } from "#src/lib/session-import.ts";
import { sessionTemplateCsv } from "#src/lib/sessions.ts";

const CLOCK: EventClock = {
  zone: "Asia/Riyadh",
  dayStartHour: 4,
  startsAt: "2026-11-01T13:00:00.000Z",
  endsAt: "2026-11-03T20:00:00.000Z",
};
const COLUMNS = "type,title_en,title_ar,start,end,place_en";
const ROW = "talk,Opening talk,,2026-11-02 18:00,2026-11-02 19:00,Main hall";

describe("rows that are pasted or come out of a file", () => {
  it("are nothing while there is nothing", () => {
    expect(readRows("", CLOCK)).toBeNull();
    expect(readRows(" \n\n ", CLOCK)).toBeNull();
  });

  it("are read by the names of their columns", () => {
    const read = readRows(`${COLUMNS}\n${ROW}\ntalk,,,2026-11-02 18:00,2026-11-02 19:00,`, CLOCK);
    expect(read?.rows.map(({ titleEn, placeEn }) => [titleEn, placeEn])).toEqual([
      ["Opening talk", "Main hall"],
    ]);
    expect(read?.failed).toEqual([{ line: 3, issue: "title" }]);
    expect(readRows(sessionTemplateCsv(), CLOCK)?.rows).toHaveLength(1);
  });

  it("are read in the template's order when they were copied without those names, by their own numbers", () => {
    const copied = [
      ["talk", "Opening talk", "", "2026-11-02 18:00", "2026-11-02 19:00", "Main hall"],
      ["", "", "", "", "", ""],
      ["workshop", "Sadu weaving", "", "2026-11-02 21:00", "2026-11-02 20:00", ""],
    ]
      .map((cells) => cells.join("\t"))
      .join("\n");
    const read = readRows(copied, CLOCK);
    expect(read?.rows.map(({ titleEn }) => titleEn)).toEqual(["Opening talk"]);
    expect(read?.failed).toEqual([{ line: 3, issue: "endsAt:before_start" }]);
  });

  it("say of any other text that its rows could not be read", () => {
    const read = readRows("Dear team\nhere is the plan", CLOCK);
    expect(read?.rows).toEqual([]);
    expect(read?.failed.map(({ line }) => line)).toEqual([1, 2]);
  });
});
