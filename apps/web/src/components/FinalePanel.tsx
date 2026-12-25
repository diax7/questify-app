"use client";

import { formatEventTime, zoneLabel, type Language } from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { FinaleDrawer } from "#src/components/onsite/FinaleDrawer.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi, eventPages } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { dateTime } from "#src/lib/clock.ts";
import {
  finaleInTime,
  finaleReadingOf,
  resultsKeyOf,
  type FinaleReading,
} from "#src/lib/finale.ts";
import { textFor } from "#src/lib/quests.ts";
import { useNow } from "#src/lib/use-now.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { InfoTip } from "#src/ui/InfoTip.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { Section } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Props = Readonly<{ language: Language; organizerId: string; eventId: string; owner: boolean }>;
type Finale = NonNullable<FinaleReading["finale"]>;

/** What the address names while the finale's form is open. */
const FORM = "finale";

/** Clears the finale: it asks first, and `done` hears what to say once the screens stop showing it. */
function useClear(language: Language, api: string, done: (says: string) => void) {
  const t = useTranslator(language);
  const { send } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const clear = () =>
    ask({
      title: t("finale.clearTitle"),
      body: t("finale.clearBody"),
      confirmLabel: t("finale.clear"),
      tone: "danger",
      run: async () => {
        if ((await send({ method: "DELETE", path: "/finale" })) !== null) {
          done(t("finale.cleared"));
        }
      },
    });
  return { clear, dialog };
}

/** The finale's time with its last push, and where the winners stand with the way to their page. */
function FinaleRows({
  language,
  reading: { state, endsAt },
  finale: { startsAt, started, goalTitle },
  resultsPage,
  edit,
  menu,
}: Readonly<{
  language: Language;
  reading: FinaleReading;
  finale: Finale;
  resultsPage: string;
  /** Left out where nothing can be changed any more. */
  edit: (() => void) | undefined;
  menu: MenuItems;
}>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const at = (iso: string) => formatEventTime(new Date(iso), zone, language);
  return (
    <List flat label={t("finale.title")}>
      <ListRow
        language={language}
        icon="clock"
        title={dateTime(new Date(startsAt), zone, language)}
        state={
          started ? (
            <>
              <Badge tone="success">{t("liveOps.finaleStarted")}</Badge>
              {infoTip(t, "finale.started")}
            </>
          ) : undefined
        }
        facts={[
          zoneLabel(zone, language),
          goalTitle === null ? null : t("liveOps.lastPush", { goal: textFor(goalTitle, language) }),
        ]}
        action={
          edit === undefined ? undefined : (
            <Button changes size="sm" onClick={edit}>
              {t("studio.row.edit")}
            </Button>
          )
        }
        menu={menu}
      />
      <ListRow
        language={language}
        art="trophy"
        title={t("results.title")}
        state={
          <InfoTip label={t("common.info")} subject={t("results.title")}>
            {t(resultsKeyOf(state), { end: endsAt === null ? "—" : at(endsAt) })}
          </InfoTip>
        }
        action={
          <ButtonLink size="sm" href={resultsPage}>
            {t("finale.results.link")}
          </ButtonLink>
        }
      />
    </List>
  );
}

/** No finale is set, and the owner's way to set one. */
function NoFinale({
  language,
  add,
}: Readonly<{ language: Language; add: (() => void) | undefined }>) {
  const t = useTranslator(language);
  return (
    <StateView
      art="trophy"
      title={t("liveOps.noFinale")}
      action={
        add === undefined ? undefined : (
          <Button changes onClick={add}>
            {t("liveOps.setFinale")}
          </Button>
        )
      }
    />
  );
}

/** What stands in the section once it is read: the finale with the winners' place, or that there is none. */
function FinaleBody({
  language,
  reading,
  resultsPage,
  edit,
  menu,
}: Readonly<{
  language: Language;
  reading: FinaleReading | null;
  resultsPage: string;
  edit: (() => void) | undefined;
  menu: MenuItems;
}>) {
  if (reading === null) {
    return null;
  }
  return reading.finale === null ? (
    <NoFinale language={language} add={edit} />
  ) : (
    <FinaleRows
      language={language}
      reading={reading}
      finale={reading.finale}
      resultsPage={resultsPage}
      edit={edit}
      menu={menu}
    />
  );
}

/** What the owner can still do with the finale: once it has started, or its time has passed, only clear it. */
function mayOf(reading: FinaleReading | null, owner: boolean, now: number | null) {
  if (reading === null || !owner) {
    return { change: false, clear: false };
  }
  const { finale } = reading;
  return {
    change: finale?.started !== true && finaleInTime(reading, now ?? 0),
    clear: finale !== null,
  };
}

/**
 * The event's live finale on the Big screen page (T-307b, FR-254, FR-1621): the time the countdown runs to, an optional
 * community goal as the last push, and where the winners stand. Only the owner sets or clears it; the winners are
 * confirmed and revealed on the Prizes and results page, never here.
 */
export function FinalePanel({ owner, ...place }: Props) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const read = useEventRead(`${api}/finale`, finaleReadingOf, api);
  const { editing, edit, close } = useDrawerAddress();
  const { say } = useToast();
  const reading = read.state.kind === "ready" ? read.state.value : null;
  const may = mayOf(reading, owner, useNow());
  const open = may.change && editing === FORM;
  const answered = useAnswered(open, close);
  const done = (says: string) => (open ? answered({ says, settled: true }) : say(says));
  const { clear, dialog } = useClear(language, api, done);
  const menu: MenuItems = [
    may.clear && { label: t("finale.clear"), icon: "trash", danger: true, select: clear },
  ];
  return (
    <Section
      title={t("finale.title")}
      info={infoTip(t, "finale.intro")}
      actions={owner ? undefined : <Badge>{t("studio.state.ownerOnly")}</Badge>}
    >
      <Awaited language={language} read={read}>
        <FinaleBody
          language={language}
          reading={reading}
          resultsPage={`${eventPages(place)}/prizes`}
          edit={may.change ? () => edit(FORM) : undefined}
          menu={menu}
        />
      </Awaited>
      {open && reading !== null ? (
        <FinaleDrawer
          language={language}
          api={api}
          reading={reading}
          menu={menu}
          close={close}
          done={done}
        />
      ) : null}
      {dialog}
    </Section>
  );
}
