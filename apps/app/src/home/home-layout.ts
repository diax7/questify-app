import {
  DEFAULT_COMPOSED_QUESTIFY_HOME,
  type ComposedConfig,
  type ComposedQuestifyHome,
  type QuestifyHomeBlock,
  type TapAction,
} from "@questify/shared";
import { tapOutcome, type TapOutcome } from "#src/event/home-content.ts";

/**
 * Questify home's blocks and banner from the configuration the phone holds (T-713, FR-1838): the order the platform chose,
 * or the order Home always had while no configuration has been read (or the copy cannot be read).
 */
export function homeLayoutOf(config: ComposedConfig | undefined): ComposedQuestifyHome {
  return config?.questifyHome ?? DEFAULT_COMPOSED_QUESTIFY_HOME;
}

export type TodayTile = Extract<QuestifyHomeBlock, "streak" | "dailyChallenge" | "dailyWord">;

/** What Home draws, from its top down: a block, or the tiles of today side by side. */
export type HomePart =
  | Readonly<{ kind: "today"; tiles: readonly TodayTile[] }>
  | Readonly<{ kind: "block"; block: Exclude<QuestifyHomeBlock, TodayTile> }>;

const isTile = (block: QuestifyHomeBlock): block is TodayTile =>
  block === "streak" || block === "dailyChallenge" || block === "dailyWord";

/** The blocks in the platform's order; those about today that stand beside each other share one strip. */
export function homeParts(blocks: readonly QuestifyHomeBlock[]): readonly HomePart[] {
  const parts: HomePart[] = [];
  for (const block of blocks) {
    const last = parts[parts.length - 1];
    if (!isTile(block)) parts.push({ kind: "block", block });
    else if (last?.kind === "today") {
      parts[parts.length - 1] = { kind: "today", tiles: [...last.tiles, block] };
    } else parts.push({ kind: "today", tiles: [block] });
  }
  return parts;
}

/** What decides whether a part of Home has anything to show. */
export type PageFacts = Readonly<{
  signedIn: boolean;
  /** An event stands at the gate; without one the way in is there already. */
  atGate: boolean;
  slides: number;
  notices: number;
  invitations: number;
  operator: number;
  /** The player's events but the one at the gate. */
  others: number;
  /** Today's tiles there are, or all of them while they are on their way. */
  tiles: readonly TodayTile[];
}>;

const NEEDS: Readonly<Record<Exclude<QuestifyHomeBlock, TodayTile>, (page: PageFacts) => boolean>> =
  {
    banner: ({ slides }) => slides > 0,
    notices: ({ notices }) => notices > 0,
    code: ({ atGate }) => atGate,
    account: ({ signedIn }) => signedIn,
    operator: ({ operator }) => operator > 0,
    invitations: ({ invitations }) => invitations > 0,
    events: ({ others }) => others > 0,
    quests: ({ signedIn }) => signedIn,
  };

/** The parts that have something to show now, in the platform's order: one without anything leaves no gap in the page. */
export function shownParts(
  blocks: readonly QuestifyHomeBlock[],
  page: PageFacts,
): readonly HomePart[] {
  return homeParts(blocks).flatMap((part): readonly HomePart[] => {
    if (part.kind === "block") return NEEDS[part.block](page) ? [part] : [];
    const tiles = part.tiles.filter((tile) => page.tiles.includes(tile));
    return tiles.length === 0 ? [] : [{ kind: "today", tiles }];
  });
}

/** The two daily games share one read, made only while one of them is on the screen. */
export function showsDaily(blocks: readonly QuestifyHomeBlock[]): boolean {
  return blocks.includes("dailyChallenge") || blocks.includes("dailyWord");
}

/** What a tap on a Questify home slide does: only a web link leads anywhere (the other taps belong to an event). */
export function bannerOutcome(action: TapAction): TapOutcome | null {
  return action.type === "link" ? tapOutcome(action, () => false) : null;
}
