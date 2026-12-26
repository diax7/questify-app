"use client";

import { formatNumber } from "@questify/shared";
import { OnOff } from "#src/components/event/FeatureRows.tsx";
import { AddGuests } from "#src/components/joining/AddGuests.tsx";
import type { Place } from "#src/components/joining/use-joining.ts";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { useFlip } from "#src/components/organizer/use-flip.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { guestsFirst, type JoinSetup } from "#src/lib/joining.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";

/**
 * Only people on the guest list come in: a switch, saved at once, and its message says how many those are. While nobody is
 * on the list it would let in nobody, so the way to add them stands in its place; one that is on already says so.
 */
export function GuestsOnly({
  place,
  setup,
  add,
}: Readonly<{
  place: Place;
  setup: JoinSetup;
  /** Left out once nothing can change. */
  add: (() => void) | undefined;
}>) {
  const { language } = place;
  const t = useTranslator(language);
  const { rules, guests } = setup;
  const { on, busy, flip } = useFlip(language, eventApi(place), {
    path: "/join/rules",
    on: rules.guestListOnly,
    payload: (guestListOnly) => ({ guestListOnly }),
    says: (only) =>
      only ? t("office.onlyGuests", { count: formatNumber(guests, language) }) : undefined,
  });
  const label = t("joinRules.guestListOnly");
  const asks = add !== undefined && guestsFirst(setup);
  return (
    <ListRow
      // On a phone a switch stands beside the words, and a button with words of its own under them.
      tight={!asks}
      language={language}
      icon="list"
      title={label}
      state={on && guests === 0 ? <Badge tone="warning">{t("guests.empty")}</Badge> : undefined}
      action={
        asks ? (
          <AddGuests language={language} add={add} />
        ) : (
          <OnOff
            language={language}
            label={label}
            owner={add !== undefined}
            on={on}
            busy={busy}
            flip={(next) => void flip(next)}
          />
        )
      }
    />
  );
}
