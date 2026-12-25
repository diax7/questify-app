import { runHook } from "#src/testing/run-hook.ts";
import { createElement as h, useEffect, type ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { Halves } from "#src/components/Halves.tsx";
import { useInView } from "#src/components/sheet-count.ts";

vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("react-native", () => ({
  View: ({ children }: Readonly<{ children: ReactNode }>) => children,
  StyleSheet: { create: (styles: unknown) => styles },
}));

/** What each half knows of itself: how often it began, and whether it can be seen. */
const road = { begun: 0, seen: false };
const medals = { begun: 0, seen: false };

function Part({ knows }: Readonly<{ knows: typeof road }>) {
  knows.seen = useInView();
  useEffect(() => {
    knows.begun += 1;
  }, [knows]);
  return null;
}

it("keeps a half that was opened, and only the one that shows can be seen", async () => {
  const halves = { road: h(Part, { knows: road }), medals: h(Part, { knows: medals }) };
  let shows: keyof typeof halves = "road";
  const page = await runHook(
    () => shows,
    () => h(Halves<keyof typeof halves>, { shows, halves }),
  );
  expect(road).toEqual({ begun: 1, seen: true });
  expect(medals).toEqual({ begun: 0, seen: false });
  shows = "medals";
  await page.draws();
  expect(road).toEqual({ begun: 1, seen: false });
  expect(medals).toEqual({ begun: 1, seen: true });
  shows = "road";
  await page.draws();
  expect(road).toEqual({ begun: 1, seen: true });
  expect(medals).toEqual({ begun: 1, seen: false });
  await page.leaves();
});
