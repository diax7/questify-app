"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useChange } from "#src/components/organizer/use-change.ts";
import {
  banQuestion,
  pauseQuestion,
  type StandingQuestion,
} from "#src/components/players/standing-questions.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { banOf, isOutside, type EventPlayer } from "#src/lib/event-players.ts";
import { handleIn } from "#src/lib/players.ts";
import type { MenuItems } from "#src/ui/Menu.tsx";

/**
 * What only the owner decides about a player, each asked about first: pausing what they can redeem (FR-518, never by
 * itself) and banning them (FR-321), and both ways back. `itemsFor` are the lines for that player's menu, what takes
 * something away in red and the ban last; an editor gets none.
 */
export function useStanding(
  language: Language,
  api: string,
  owner: boolean,
): Readonly<{ itemsFor: (player: EventPlayer) => MenuItems; dialog: ReactNode }> {
  const t = useTranslator(language);
  const { change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const put = ({ title, body, go, tone, call, says }: StandingQuestion) =>
    ask({
      title,
      body,
      confirmLabel: go,
      ...(tone === undefined ? {} : { tone }),
      run: () => change(call, says),
    });
  const whoOf = ({ id, username }: EventPlayer) => ({ id, name: handleIn(username, language) });
  const itemsFor = (player: EventPlayer): MenuItems =>
    owner
      ? [
          !isOutside(player) && {
            label: t(player.redeemPaused ? "flags.resume" : "flags.pause"),
            icon: "gift",
            danger: !player.redeemPaused,
            select: () => put(pauseQuestion(whoOf(player), !player.redeemPaused, t)),
          },
          banOf(player) !== null && {
            label: t(banOf(player) === "ban" ? "players.ban" : "players.unban"),
            icon: "blocked",
            danger: banOf(player) === "ban",
            select: () => put(banQuestion(whoOf(player), banOf(player) === "ban", t)),
          },
        ]
      : [];
  return { itemsFor, dialog };
}
