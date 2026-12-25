import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { aQuest } from "#src/testing/quests.ts";

const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("expo-router", () => ({ router }));
vi.mock("#src/components/Controls.tsx", () => ({ Button: "Button" }));
vi.mock("#src/event/EventContext.tsx", () => ({
  useEvent: () => ({ eventId: "event-1", nfcOn: true }),
}));
vi.mock("#src/i18n/provider.tsx", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("#src/nfc/NfcTap.tsx", () => ({ useNfcSupported: () => true }));

const { Verification } = await import("#src/event/Verification.tsx");

type Way = Readonly<{ kind: string; label: string; onPress: () => void }>;

/** The buttons a quest's page shows for these ways of proving it. */
const waysFor = (...verification: string[]): readonly Way[] =>
  Verification({ quest: aQuest("quest-1", { type: "scan_qr", verification }) }).map(
    (button) => (button as ReactElement<Way>).props,
  );

/** Where the one button of a quest that is proven this way leads. */
function leadsTo(method: string): unknown {
  waysFor(method)[0]?.onPress();
  return router.push.mock.lastCall?.[0];
}

describe("Verification", () => {
  beforeEach(() => router.push.mockClear());

  it("opens the scanner on this quest, and holds it to a tag only for a tag", () => {
    const pathname = "/event/[eventId]/scan-quest";
    const here = { eventId: "event-1", quest: "quest-1" };
    expect(leadsTo("quest_qr")).toEqual({ pathname, params: here });
    expect(leadsTo("screen_qr")).toEqual({ pathname, params: here });
    expect(leadsTo("nfc")).toEqual({ pathname, params: { ...here, nfc: "1" } });
  });

  it("tells My QR which quest it is shown for, so the seal can fall there", () => {
    const here = { event: "event-1", quest: "quest-1" };
    expect(leadsTo("my_qr")).toEqual({ pathname: "/my-qr", params: here });
    expect(leadsTo("kiosk")).toEqual({ pathname: "/my-qr", params: { ...here, tab: "kiosk" } });
  });

  it("makes the quickest way the main button and the others quiet", () => {
    expect(waysFor("my_qr", "quest_qr", "nfc").map(({ kind, label }) => [kind, label])).toEqual([
      ["primary", "quests.action.tapNfc"],
      ["quiet", "questsTab.scan"],
      ["quiet", "quests.showMyQr"],
    ]);
  });
});
