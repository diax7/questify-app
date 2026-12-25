import { parseVerification, type QuestType, type QuestVerification } from "@questify/shared";
import { NEW_LIVE_BLOCK } from "#src/lib/polls.ts";
import { without } from "#src/lib/quest-config.ts";
import type { QuestDraft } from "#src/lib/quests.ts";

const PRINTED: ReadonlySet<QuestVerification> = new Set(["quest_qr", "nfc"]);

/** Whether ticking `method` must untick `item`: the screen QR against a printed code or its NFC tag (ADR-240). */
export const clashes = (method: QuestVerification, item: QuestVerification): boolean =>
  (method === "screen_qr" && PRINTED.has(item)) || (PRINTED.has(method) && item === "screen_qr");

/**
 * The methods left ticked after `method` is ticked or unticked. NFC keeps the quest QR on as its backup (FR-313):
 * ticking it ticks the QR. The screen QR never sits beside a printed code (ADR-240): ticking one side unticks the other.
 */
export function toggledVerification(
  offered: readonly QuestVerification[],
  current: readonly QuestVerification[],
  method: QuestVerification,
  on: boolean,
): QuestVerification[] {
  return offered.filter((item) => {
    if (item === method) {
      return on;
    }
    if (on && clashes(method, item)) {
      return false;
    }
    return current.includes(item) || (method === "nfc" && on && item === "quest_qr");
  });
}

/**
 * What changing the type resets: its starting config and verification, and a meet quest starts able to pay its
 * default daily cap (ADR-210).
 */
export function typeChangePatch(
  type: QuestType,
  config: QuestDraft["config"],
): Partial<QuestDraft> {
  return {
    type,
    config,
    ...(type === "meet" ? { repeatCap: 10 } : {}),
    verification: parseVerification(type, undefined) ?? [],
  };
}

type Hours = Pick<QuestDraft, "opensAt" | "closesAt">;

/** A flash quest is out during its hours; without both of them it waits to be launched, hidden until then. */
const hasHours = ({ opensAt, closesAt }: Hours): boolean => opensAt !== "" && closesAt !== "";

/** What new hours change: a flash quest is seen because of them, and hidden without. */
export const hoursPatch = (
  hours: Partial<Hours>,
  draft: Hours & Pick<QuestDraft, "flash">,
): Partial<QuestDraft> =>
  draft.flash ? { ...hours, visible: hasHours({ ...draft, ...hours }) } : hours;

/** What ticking Flash changes; without it, the quest is seen again unless it was hidden before for its own sake. */
export const flashChange = (
  flash: boolean,
  draft: Hours,
  before: Pick<QuestDraft, "flash" | "visible">,
): Partial<QuestDraft> => ({
  flash,
  visible: flash ? hasHours(draft) : before.flash || before.visible,
});

/**
 * What ticking Live poll changes. It opens when it is sent, so it is no flash quest any more; `wasFlash` says that it was
 * one until then, so a tick that is taken back leaves everything as it was.
 */
export const pollChange = (
  live: boolean,
  draft: Hours & Pick<QuestDraft, "config" | "flash">,
  before: Pick<QuestDraft, "flash" | "visible">,
  wasFlash: boolean,
): Partial<QuestDraft> => ({
  config: live ? { ...draft.config, live: NEW_LIVE_BLOCK } : without(draft.config, "live"),
  ...((live ? draft.flash : wasFlash) ? flashChange(!live, draft, before) : {}),
});
