import { pictureKind } from "#src/art/meaning.ts";
import type { NamedQuest } from "#src/event/award.ts";

/**
 * What the picture of a seal goes by: the quest, else the kind the screen knows. What is loaded ahead and what is drawn
 * both ask here, so a page never waits for another picture than its own.
 */
export const sealKind = (
  quest: NamedQuest | null | undefined,
  known?: string,
): string | undefined => (quest ? pictureKind(quest) : known);
