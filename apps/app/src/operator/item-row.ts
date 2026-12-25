import { formatNumber, type Language, type MessageKey } from "@questify/shared";
import type { TextLine } from "#src/components/text-lines.ts";
import {
  actionLabel,
  itemAction,
  type DeskInfo,
  type DeskItem,
  type Found,
  type ItemAction,
} from "#src/operator/desk.ts";

type Translate = (key: MessageKey, params?: Readonly<Record<string, string | number>>) => string;

/** What happened to a row on this desk since the scan. */
export type Done = "handed_over" | "cancelled" | "ended" | "lapsed";
export type Dones = Readonly<Record<string, Done>>;

/** A row still offers its actions until it is handed over, cancelled or ended; a lapsed offer offers them again. */
export const isOpen = (done: Done | undefined): boolean => done === undefined || done === "lapsed";

/** Resolved rows stay visible as receipts, but no longer count as pending on this scan. */
export function pendingCount(items: readonly Pick<DeskItem, "id">[], done: Dones): number {
  return items.filter((item) => isOpen(done[item.id])).length;
}

const STILL_DUE: readonly ItemAction[] = ["hand_over", "not_ready", "offer", "waiting"];

/** What can still be handed over while this player stands here: nothing on hold, and nothing at a desk that is shut. */
export const dueNow = (
  found: Found,
  done: Dones,
  desk: DeskInfo,
  now: number,
): readonly DeskItem[] =>
  found.items.filter(
    (item) => isOpen(done[item.id]) && STILL_DUE.includes(itemAction(item, desk, found, now)),
  );

/**
 * The player's prizes read again: what this desk finished stays as its receipt, what is gone from the server goes, and
 * nothing changes its place under the operator's thumb. A prize this desk is `unsure` of (a tap with no answer) does not
 * just go: it may have been handed over by that very tap, and then its receipt is still to come.
 */
export function readAgain(
  before: Found,
  now: Found,
  { done, unsure }: Readonly<{ done: Dones; unsure: readonly string[] }>,
): Found {
  const fresh = new Map(now.items.map((item) => [item.id, item]));
  const kept = before.items.flatMap((item) => {
    if (!isOpen(done[item.id])) return [item];
    const next = fresh.get(item.id);
    // Each read brings a new link to the same photo; the one that is on the page stays, so nothing flickers.
    if (next !== undefined) return [{ ...next, photo: item.photo ?? next.photo }];
    return unsure.includes(item.id) ? [item] : [];
  });
  const known = new Set(before.items.map(({ id }) => id));
  return { ...now, items: [...kept, ...now.items.filter(({ id }) => !known.has(id))] };
}

/** What makes a prize special, on one line: a rank prize, a quest's reward, an experience. */
export function itemFacts(t: Translate, language: Language, item: DeskItem): string {
  return [
    ...(item.rank === null
      ? []
      : [t("win.rankPrize", { rank: formatNumber(item.rank, language) })]),
    ...(item.questReward ? [t("win.questReward")] : []),
    ...(item.kind === "experience" ? [t("operator.desk.experience")] : []),
  ].join(" · ");
}

/** What became of a row on this desk, once it is closed. */
export function receiptOf(item: DeskItem, done: Done | undefined): MessageKey | null {
  if (done === "handed_over") {
    return item.kind === "experience" ? "operator.desk.doneExperience" : "operator.desk.done";
  }
  if (done === "cancelled") return "operator.desk.cancelled";
  return done === "ended" ? "operator.desk.ended" : null;
}

/** What the desk says about an open row: a lapsed offer, a hold, the pickup time left, who it waits for. */
export function stateLines(
  t: Translate,
  row: Readonly<{
    action: ItemAction;
    done: Done | undefined;
    player: string;
    minutes: number | null;
  }>,
): TextLine[] {
  const { action, done, player, minutes } = row;
  const lines: TextLine[] = [];
  if (!isOpen(done)) return lines;
  if (done === "lapsed") {
    lines.push({ key: "notAccepted", text: t("operator.desk.notAccepted"), props: {} });
  }
  if (action === "held") {
    const props = { accessibilityRole: "alert" } as const;
    lines.push({ key: "held", text: t("operator.desk.held"), props });
  }
  if (minutes !== null) {
    const text = t("operator.desk.pickupLeft", { minutes: String(minutes) });
    lines.push({ key: "pickupLeft", text, props: { muted: true } });
  }
  if (action === "not_ready") {
    lines.push({ key: "notReady", text: t("operator.desk.notReady", { player }), props: {} });
  }
  if (action === "waiting") {
    const text = t("operator.desk.waitingAccept", { player });
    lines.push({ key: "waiting", text, props: { accessibilityLiveRegion: "polite" } });
  }
  return lines;
}

/** The row's buttons: the hand-over (or offer) button with its words, and Cancel. */
export function controlsOf(
  item: DeskItem,
  action: ItemAction,
  done: Done | undefined,
): Readonly<{ handOver: MessageKey | null; cancel: boolean }> {
  if (!isOpen(done)) {
    return { handOver: null, cancel: false };
  }
  return {
    handOver: action === "hand_over" || action === "offer" ? actionLabel(item) : null,
    cancel: action !== "blocked",
  };
}
