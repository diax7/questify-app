import { beforeEach, expect, it, vi } from "vitest";
import { INTRO_KEY } from "#src/onboarding/intro-state.ts";
import { followWithStory, goIn, storyDue } from "#src/onboarding/open-joined.ts";

const nav = vi.hoisted(() => ({ replace: vi.fn(), getItem: vi.fn(), setItem: vi.fn() }));
vi.mock("expo-router", () => ({ router: nav }));
vi.mock("#src/api/app-session.ts", () => ({ keyValueStore: nav }));
beforeEach(() => vi.clearAllMocks());

it("knows whether this phone still has the story to come", async () => {
  nav.getItem.mockResolvedValue(null);
  expect(await storyDue()).toBe(true);
  nav.getItem.mockResolvedValue("seen");
  expect(await storyDue()).toBe(false);
});

it("lets the story follow a join, and leaves it to the story to note that it was seen", () => {
  followWithStory("abc");
  expect(nav.replace).toHaveBeenCalledExactlyOnceWith("/intro?event=abc");
  expect(nav.setItem).not.toHaveBeenCalled();
});

it("goes straight into the event when a person says so, with no story to come later", async () => {
  await goIn("abc");
  expect(nav.setItem).toHaveBeenCalledWith(INTRO_KEY, "seen");
  expect(nav.replace).toHaveBeenCalledExactlyOnceWith("/event/abc?joined=1");
});
