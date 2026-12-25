"use client";

import type { Language } from "@questify/shared";
import styles from "#src/components/rewards/rewards.module.css";
import { useDeskHours } from "#src/components/rewards/use-desk-hours.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { textFor } from "#src/lib/quests.ts";
import { needsDesk, type Shelf } from "#src/lib/reward-shelf.ts";
import { deskEndsBeforeClose, deskIsSet } from "#src/lib/rewards.ts";
import { PlaceLink } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** Where the desk stands and when it is open, in one line; a long place is cut there, and whole in the desk's form. */
function DeskLine({
  name,
  place,
  hours,
  href,
}: Readonly<{ name: string; place: string; hours: string; href: string | undefined }>) {
  const line = (
    <>
      <Icon name="pin" />
      <strong>
        {/* Many teams begin the place with the desk's name themselves. */}
        <bdi>{place.startsWith(name) ? place : `${name}: ${place}`}</bdi>
      </strong>
      <span>{hours}</span>
    </>
  );
  return href === undefined ? (
    <p className={styles.desk}>{line}</p>
  ) : (
    <PlaceLink className={styles.desk} href={href}>
      {line}
    </PlaceLink>
  );
}

type Desk = Readonly<{
  language: Language;
  shelf: Shelf;
  /** The address of its form, and the press that opens it; left out once nothing in the shop can change. */
  href: string | undefined;
  open: (() => void) | undefined;
}>;

/** The desk while it has no place yet: red once the shelf holds something that is handed over there. */
function NoPlace({ language, shelf: { rewards }, href, open }: Desk) {
  const t = useTranslator(language);
  const missing = needsDesk(rewards);
  return (
    <ListRow
      language={language}
      icon="pin"
      title={t("rewards.desk.title")}
      href={href}
      state={<Badge tone={missing ? "danger" : "neutral"}>{t("office.notSet")}</Badge>}
      action={
        missing && open !== undefined ? (
          <Button changes size="sm" onClick={open}>
            {t("studio.do.desk")}
          </Button>
        ) : undefined
      }
    />
  );
}

/** The prize desk in one line over the shelf. While something is wrong with it, it is a row that says what. */
export function DeskRow({
  now,
  ...desk
}: Desk &
  Readonly<{
    /** Null until the page knows the time. */
    now: number | null;
  }>) {
  const {
    language,
    shelf: { shop },
    href,
  } = desk;
  const t = useTranslator(language);
  const hours = useDeskHours(language, shop.desk, now);
  const name = t("rewards.desk.title");
  const place = textFor(shop.desk.location, language);
  const set = deskIsSet(shop.desk);
  if (set && !deskEndsBeforeClose(shop)) {
    return <DeskLine name={name} place={place} hours={hours} href={href} />;
  }
  return (
    <List label={name}>
      {set ? (
        <ListRow
          language={language}
          icon="pin"
          title={name}
          href={href}
          state={<Badge tone="warning">{t("office.deskClosesFirst")}</Badge>}
          facts={[place, hours]}
        />
      ) : (
        <NoPlace {...desk} />
      )}
    </List>
  );
}
