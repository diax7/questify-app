import { createElement, type ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { place } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { keyFor } from "#src/operator/station-flow.ts";

vi.mock("#src/api/app-session.ts", () => ({ api: { session: {} }, keyValueStore: {} }));
vi.mock("#src/config/remote.ts", () => ({ loadEventConfig: async () => undefined }));
vi.mock("#src/i18n/provider.tsx", () => ({
  TermsScope: ({ children }: Readonly<{ children: ReactNode }>) => children,
}));
vi.mock("#src/operator/use-shift.ts", () => ({ useShift: () => ({ station: null }) }));
vi.mock("#src/operator/use-stations.ts", () => ({ useStations: () => ({}) }));
vi.mock("#src/operator/use-waiting.ts", () => ({ useWaiting: () => ({}) }));

const { OperatorProvider, useOperator } = await import("#src/operator/OperatorContext.tsx");

const SCAN = { code: "N".repeat(50), place: "station" };

/** Someone opens operator mode, sends an award and a scan, gets no answer to either, and leaves again. */
async function shift(fresh: string) {
  const seen: { mode?: ReturnType<typeof useOperator> } = {};
  const Page = () => {
    seen.mode = useOperator();
    return null;
  };
  const inside = () =>
    createElement(OperatorProvider, { eventId: "event", children: createElement(Page) });
  const hook = await runHook(() => null, inside);
  const { keys, scans } = seen.mode!;
  const { memory, key, again } = keyFor(scans.current, SCAN, Date.now(), () => fresh);
  scans.current = memory;
  const award = keys.of("award");
  await hook.leaves();
  return { award, scan: { key, again } };
}

beforeEach(() => {
  place.path = "/operator/event";
});

it("asks under the same key again after operator mode was left, as new terms make everyone do", async () => {
  const before = await shift("first");
  expect(before.scan).toEqual({ key: "first", again: false });
  const after = await shift("second");
  expect(after.award).toBe(before.award);
  expect(after.scan).toEqual({ key: "first", again: true });
});
