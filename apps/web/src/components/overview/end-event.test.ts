import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { EventInfo } from "#src/components/organizer/EventScope.tsx";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => "/en",
}));
vi.mock("#src/components/organizer/use-change.ts", () => ({ useChange: () => ({}) }));

const { useEndEvent } = await import("#src/components/overview/EventHead.tsx");
const { ReadOnlyScope } = await import("#src/ui/ReadOnly.tsx");

/** The words of the menu's line for this person, or nothing. */
function lineFor(given: Readonly<{ owner: boolean; statusNow: string }>, readOnly = false): string {
  const info = {
    language: "en",
    organizerId: "o",
    eventId: "e",
    owner: given.owner,
    facts: { name: { en: "Fair", ar: null }, statusNow: given.statusNow },
  } as unknown as EventInfo;
  const Line = (): ReactNode => {
    const { line } = useEndEvent(info);
    return line ? `${line.label}${line.danger === true ? ", red" : ""}` : "nothing";
  };
  const line = createElement(Line);
  return renderToStaticMarkup(
    readOnly ? createElement(ReadOnlyScope, { readOnly: true, children: line }) : line,
  );
}

describe("ending an event before its time, on its own page and in the control room", () => {
  it("is offered to the owner while it runs", () => {
    expect(lineFor({ owner: true, statusNow: "live" })).toBe("End the event now, red");
  });

  it("is offered to nobody else, and at no other time", () => {
    expect(lineFor({ owner: false, statusNow: "live" })).toBe("nothing");
    for (const statusNow of ["draft", "scheduled", "ended", "archived"])
      expect(lineFor({ owner: true, statusNow })).toBe("nothing");
    expect(lineFor({ owner: true, statusNow: "live" }, true)).toBe("nothing");
  });
});
