"use client";

import { formatNumber, joinList, termFor, type Language, type NameDisplay } from "@questify/shared";
import type { ReactNode } from "react";
import { OnOff } from "#src/components/event/FeatureRows.tsx";
import type { Place } from "#src/components/joining/use-joining.ts";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { useFlip } from "#src/components/organizer/use-flip.ts";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import type { JoinSetup } from "#src/lib/joining.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** What a player is called, in the words of the setting. */
export const NAMED = {
  username: "names.display.username",
  full_name: "names.display.fullName",
  both: "names.display.both",
} as const satisfies Record<NameDisplay, string>;

type Setting = Readonly<{
  place: Place;
  setup: JoinSetup;
  /** The address of a setting's form; left out once nothing can change. */
  hrefOf: ((name: string) => string) | undefined;
}>;

/** Only people on the guest list come in: a switch, saved at once. With nobody on the list it says that. */
function GuestsOnly({
  place,
  setup: { rules, guests },
  changes,
}: Omit<Setting, "hrefOf"> & Readonly<{ changes: boolean }>) {
  const { language } = place;
  const t = useTranslator(language);
  const { on, busy, flip } = useFlip(language, eventApi(place), {
    path: "/join/rules",
    on: rules.guestListOnly,
    payload: (guestListOnly) => ({ guestListOnly }),
  });
  const label = t("joinRules.guestListOnly");
  return (
    <ListRow
      tight
      language={language}
      icon="list"
      title={label}
      state={on && guests === 0 ? <Badge tone="warning">{t("guests.empty")}</Badge> : undefined}
      action={
        <OnOff
          language={language}
          label={label}
          owner={changes}
          on={on}
          busy={busy}
          flip={(next) => void flip(next)}
        />
      }
    />
  );
}

/** What everybody gets who joins, until somebody has it: from then on it stays. */
function Welcome({ place: { language }, setup, hrefOf }: Setting) {
  const t = useTranslator(language);
  const { currency } = useEventTerms();
  const { welcomePoints } = setup.rules;
  const { welcomeLocked } = setup;
  return (
    <ListRow
      language={language}
      icon="gift"
      title={t("joinRules.welcome")}
      href={welcomeLocked ? undefined : hrefOf?.("welcome")}
      state={
        welcomeLocked ? (
          <>
            <Badge>{t("office.fixed")}</Badge>
            {infoTip(t, "joinRules.welcomeLocked")}
          </>
        ) : undefined
      }
      facts={[
        welcomePoints === null
          ? t("office.noBonus")
          : t("rewards.priceShort", {
              points: formatNumber(welcomePoints, language),
              currency: termFor(currency, language),
            }),
      ]}
    />
  );
}

/** How players are named, and who sees a full name when it shows one. */
function useNaming(language: Language, { display, audience }: JoinSetup["names"]) {
  const t = useTranslator(language);
  return [t(NAMED[display]), display === "username" ? null : t(`names.audience.${audience}`)];
}

/**
 * Who can join, each setting with how it stands now: a press on it opens its form. `before` are the settings of the event
 * itself that stand with them on their own page.
 */
export function JoinRules({
  place,
  setup,
  hrefOf,
  before,
}: Setting & Readonly<{ before?: ReactNode }>) {
  const { language } = place;
  const t = useTranslator(language);
  const naming = useNaming(language, setup.names);
  const { emailDomains } = setup.rules;
  return (
    <List label={t("joinRules.title")}>
      {before}
      <GuestsOnly place={place} setup={setup} changes={hrefOf !== undefined} />
      <ListRow
        language={language}
        icon="mail"
        title={t("joinRules.domains")}
        href={hrefOf?.("domains")}
        facts={[
          emailDomains.length === 0 ? t("office.anyEmail") : joinList(emailDomains, language),
        ]}
      />
      <Welcome place={place} setup={setup} hrefOf={hrefOf} />
      <ListRow
        language={language}
        icon="user"
        title={t("names.display")}
        href={hrefOf?.("names")}
        facts={naming}
      />
    </List>
  );
}
