"use client";

import { formatNumber, joinList, termFor, type Language, type NameDisplay } from "@questify/shared";
import type { ReactNode } from "react";
import styles from "#src/components/joining/joining.module.css";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import type { JoinSetup } from "#src/lib/joining.ts";
import type { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import type { IconName } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** What a player is called, in the words of the setting. */
export const NAMED = {
  username: "names.display.username",
  full_name: "names.display.fullName",
  both: "names.display.both",
} as const satisfies Record<NameDisplay, string>;

/** Where the forms of the settings open; left out once nothing can change. */
type Forms = Pick<ReturnType<typeof useDrawerAddress>, "edit" | "editHref"> | undefined;

/** One setting with how it stands now, and at its end the way to change it, or that it stays as it is and why. */
function Setting({
  language,
  icon,
  title,
  name,
  forms,
  facts,
  fixed,
}: Readonly<{
  language: Language;
  icon: IconName;
  title: string;
  /** Its form, by its name in the address. */
  name: "domains" | "welcome" | "names";
  forms: Forms;
  facts: readonly ReactNode[];
  /** What says why it cannot change any more. */
  fixed?: ReactNode;
}>) {
  const t = useTranslator(language);
  const row = { language, icon, title, facts };
  if (fixed !== undefined) {
    const stays = (
      <span className={styles.fixed}>
        <Badge>{t("office.fixed")}</Badge>
        {fixed}
      </span>
    );
    return <ListRow {...row} action={stays} />;
  }
  const action = t("studio.row.edit");
  const edit = forms && (
    <Button
      changes
      size="sm"
      aria-label={t("liveOps.rowAction", { action, name: title })}
      onClick={() => forms.edit(name)}
    >
      {action}
    </Button>
  );
  return <ListRow {...row} href={forms?.editHref(name)} action={edit} />;
}

/** How players are named, and who sees a full name when it shows one. */
function useNaming(language: Language, { display, audience }: JoinSetup["names"]) {
  const t = useTranslator(language);
  return [t(NAMED[display]), display === "username" ? null : t(`names.audience.${audience}`)];
}

/** What everybody gets who joins, in the event's own currency. */
function useWelcome(language: Language, points: number | null): string {
  const t = useTranslator(language);
  const { currency } = useEventTerms();
  return points === null
    ? t("office.noBonus")
    : t("rewards.priceShort", {
        points: formatNumber(points, language),
        currency: termFor(currency, language),
      });
}

/**
 * Who can join, each setting with how it stands now and the way to change it. `before` are the settings of the event
 * itself that stand with them on their own page, `children` what comes after them. The welcome bonus stays as it is from
 * the moment somebody has it.
 */
export function JoinRules({
  language,
  setup,
  forms,
  before,
  children,
}: Readonly<{
  language: Language;
  setup: JoinSetup;
  forms: Forms;
  before?: ReactNode;
  children?: ReactNode;
}>) {
  const t = useTranslator(language);
  const naming = useNaming(language, setup.names);
  const { emailDomains, welcomePoints } = setup.rules;
  const welcome = useWelcome(language, welcomePoints);
  const of = { language, forms };
  return (
    <List label={t("joinRules.title")}>
      {before}
      <Setting
        {...of}
        icon="mail"
        title={t("joinRules.domains")}
        name="domains"
        facts={[
          emailDomains.length === 0 ? t("office.anyEmail") : joinList(emailDomains, language),
        ]}
      />
      <Setting
        {...of}
        icon="gift"
        title={t("joinRules.welcome")}
        name="welcome"
        facts={[welcome]}
        fixed={setup.welcomeLocked ? infoTip(t, "joinRules.welcomeLocked") : undefined}
      />
      <Setting {...of} icon="user" title={t("names.display")} name="names" facts={naming} />
      {children}
    </List>
  );
}
