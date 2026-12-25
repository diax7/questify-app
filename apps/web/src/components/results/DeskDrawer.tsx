"use client";

import { formatNumber, type Language } from "@questify/shared";
import { personHref } from "#src/components/inbox/person.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useDeskHours } from "#src/components/rewards/use-desk-hours.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { dateTime } from "#src/lib/clock.ts";
import { handleOf } from "#src/lib/players.ts";
import { named, type Place, type Results } from "#src/lib/prizes.ts";
import { textFor } from "#src/lib/quests.ts";
import { readShelf } from "#src/lib/reward-shelf.ts";
import { deskIsSet, type DeskView } from "#src/lib/rewards.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** Where the winners go, when somebody is there, and until when. An event that only gives experiences has no desk. */
function Where({
  language,
  desk,
  until,
}: Readonly<{ language: Language; desk: DeskView; until: string | null }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const hours = useDeskHours(language, desk, Date.now());
  return (
    <List label={t("rewards.desk.title")}>
      {deskIsSet(desk) ? (
        <ListRow
          language={language}
          icon="pin"
          title={textFor(desk.location, language)}
          facts={[hours]}
        />
      ) : null}
      {until === null ? null : (
        <ListRow
          language={language}
          icon="clock"
          title={t("office.collectBy", { date: dateTime(new Date(until), zone, language) })}
        />
      )}
    </List>
  );
}

function Winner({
  language,
  place: { rank, enrollmentId, player, prize },
  pages,
}: Readonly<{ language: Language; place: Place; pages: string }>) {
  const t = useTranslator(language);
  return (
    <ListRow
      language={language}
      picture={
        <Avatar
          name={player.avatar}
          frame={player.frame}
          username={player.username ?? ""}
          size={44}
        />
      }
      title={handleOf(player.username, language)}
      href={personHref(pages, enrollmentId)}
      facts={[
        prize === null ? null : named(prize.name, language),
        t("results.place", { rank: formatNumber(rank, language) }),
      ]}
    />
  );
}

/**
 * The prize desk after the winners are known (FR-521): where it stands and until when, and everybody whose prize still
 * waits there. The people at the desk hand it over in the operators' app; they are on the page "On site".
 */
export function DeskDrawer({
  language,
  api,
  pages,
  results: { places, claimUntil },
  close,
}: Readonly<{
  language: Language;
  api: string;
  /** The address of the event's pages. */
  pages: string;
  results: Results;
  close: () => void;
}>) {
  const t = useTranslator(language);
  const shelf = useEventRead(`${api}/rewards`, readShelf, api);
  const waiting = places.filter(({ prizeStatus }) => prizeStatus === "reserved");
  return (
    <Drawer
      language={language}
      title={t("rewards.desk.title")}
      close={close}
      foot={<ButtonLink href={`${pages}/operators`}>{t("studio.menu.onSite")}</ButtonLink>}
    >
      <Awaited language={language} read={shelf}>
        {shelf.state.kind === "ready" ? (
          <Where language={language} desk={shelf.state.value.shop.desk} until={claimUntil} />
        ) : null}
      </Awaited>
      <DrawerPart
        title={t("office.waitingCount", { count: formatNumber(waiting.length, language) })}
      >
        <List ordered>
          {waiting.map((place) => (
            <Winner key={place.enrollmentId} language={language} place={place} pages={pages} />
          ))}
        </List>
      </DrawerPart>
    </Drawer>
  );
}
