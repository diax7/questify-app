import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@questify/shared";
import type { Me, PlayerState } from "#src/auth/player-state.ts";
import { questifyTabs } from "#src/questify/tabs.ts";

const TABS = questifyTabs({ status: "signed_out", ended: false });
const profileIcon = (state: PlayerState) => questifyTabs(state).at(-1)?.icon;
const playerWith = (avatar: string): PlayerState => ({
  status: "signed_in",
  me: { avatar } as Me,
});

describe("the bar outside events (FR-830, T-404d)", () => {
  it("reads Home, Explore, Scan, Journey, Profile, with Scan in the middle", () => {
    expect(TABS.map((tab) => tab.name)).toEqual(["home", "explore", "scan", "journey", "profile"]);
    expect(TABS[2]?.name).toBe("scan");
  });

  it("names Journey «رحلتي» in Arabic and Journey in English", () => {
    const journey = TABS.find((tab) => tab.name === "journey");
    expect(journey).toBeDefined();
    expect(MESSAGES[journey!.title]).toEqual({ ar: "رحلتي", en: "Journey" });
  });

  it("shows the player's own character on Profile, and a hat for somebody who has none", () => {
    expect(profileIcon(playerWith("owl"))).toBe("avatar-owl");
    expect(profileIcon(playerWith("one a newer server adds"))).toBe("avatar-hat");
    expect(profileIcon({ status: "signed_out", ended: false })).toBe("avatar-hat");
  });

  it("keeps the place free while the profile is on its way, and stops waiting when it cannot be read", () => {
    expect(profileIcon({ status: "loading" })).toBeNull();
    expect(profileIcon({ status: "signed_in", me: undefined, waiting: true })).toBeNull();
    expect(profileIcon({ status: "signed_in", me: undefined })).toBe("avatar-hat");
  });

  it("has a route file for every tab, and a text for every title", () => {
    for (const tab of TABS) {
      const route = join(import.meta.dirname, "..", "..", "app", "(questify)", `${tab.name}.tsx`);
      expect(existsSync(route), route).toBe(true);
      expect(MESSAGES[tab.title].ar.length).toBeGreaterThan(0);
    }
  });
});
