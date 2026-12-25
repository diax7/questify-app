"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useState } from "react";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { Awaited, allOf } from "#src/components/organizer/Awaited.tsx";
import { eventApi, eventPages, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { explainItem } from "#src/components/organizer/explain-item.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useRemoval } from "#src/components/organizer/use-removal.tsx";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { DeskDrawer } from "#src/components/results/DeskDrawer.tsx";
import { ItemDrawer } from "#src/components/results/ItemDrawer.tsx";
import { Moment } from "#src/components/results/Moment.tsx";
import { Places } from "#src/components/results/Places.tsx";
import { PrizeDrawer } from "#src/components/results/PrizeDrawer.tsx";
import { QuestItems, givenBy } from "#src/components/results/QuestItems.tsx";
import { RankPrizes } from "#src/components/results/RankPrizes.tsx";
import { RevealDrawer } from "#src/components/results/RevealDrawer.tsx";
import { Rules, RulesDrawer } from "#src/components/results/Rules.tsx";
import { StepsLine } from "#src/components/results/StepsLine.tsx";
import { useClosing } from "#src/components/results/use-closing.tsx";
import { WithDesk } from "#src/components/results/WithDesk.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  named,
  prizeSettingsOf,
  resultsOf,
  type Prize,
  type PrizeSettings,
  type Results,
} from "#src/lib/prizes.ts";
import { linked, questItemsOf, type QuestItem } from "#src/lib/quest-items.ts";
import { nextAct, prizesOut, type NextAct } from "#src/lib/result-steps.ts";
import type { ConsoleRead } from "#src/lib/use-console-read.ts";
import {
  DESK,
  NEW_ITEM,
  REVEAL,
  RULES,
  drawerOf,
  eventCodeOf,
  mayChange,
  rulesPage,
  type MayChange,
  type WinnersDrawer,
} from "#src/lib/winners-page.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

/** The places move while the event runs, and the prizes while the desk hands them over. */
const EVERY_MS = 30_000;

const NO_PRIZES: readonly Prize[] = [];
const NO_ITEMS: readonly QuestItem[] = [];

const answerOf = <T,>({ state }: Readonly<{ state: ConsoleRead<T> }>): T | undefined =>
  state.kind === "ready" ? state.value : undefined;

/** How many prizes wait at the desk; none while the results are not there. */
const waitingIn = (results: Results | undefined): number =>
  results === undefined ? 0 : prizesOut(results.places).waiting;

/** Everything the page shows, as it was last read, and what the owner does with the results. */
function useWinners(place: Place) {
  const { language } = place;
  const api = eventApi(place);
  const info = useEventInfo();
  const status = info?.facts?.statusNow;
  const reads = {
    results: useEventRead(`${api}/results`, resultsOf, api, EVERY_MS),
    settings: useEventRead(`${api}/rank-prizes`, prizeSettingsOf, api),
    items: useEventRead(`${api}/quest-items`, questItemsOf, api, EVERY_MS),
  };
  const code = answerOf(useEventRead(api, eventCodeOf, api));
  const results = answerOf(reads.results);
  const standing = results?.state ?? null;
  const closing = useClosing(language, api, results ?? null, () => void reads.results.refresh());
  const owner = info?.owner === true;
  const waiting = waitingIn(results);
  const act = nextAct({ status, results: standing, owner, paying: closing.paying, waiting });
  return {
    api,
    reads,
    results,
    settings: answerOf(reads.settings),
    items: answerOf(reads.items),
    code,
    closing,
    act,
    /** How many prizes wait at the desk. */
    waiting,
    may: { ...mayChange(status, standing), reveal: act === "reveal", desk: act === "handOver" },
    /** Whether all of it is known: only then an address can turn out to lead nowhere. */
    known: status !== undefined && allOf(...Object.values(reads)).state.kind === "ready",
  };
}

type Winners = ReturnType<typeof useWinners>;

/** Which drawer the address opens over the page, and what follows its answer. */
function useOpenDrawer({ settings, items, may, known }: Winners) {
  const drawers = useDrawerAddress();
  const { editing, adding, close } = drawers;
  const { say } = useToast();
  const prize = useOpened(settings?.prizes ?? NO_PRIZES, editing);
  const item = useOpened(items ?? NO_ITEMS, editing);
  const opened = drawerOf({ editing, adding }, { prize, item }, may);
  const answered = useAnswered(opened !== null, close);
  const asks = adding || editing !== null;
  useDropDeadLink(known && asks && opened === null, close);
  const done = (says: string) => (opened === null ? say(says) : answered({ says, settled: true }));
  return { drawers, opened, answered, done };
}

/** What the menus of the prizes and the items hold: the way off the list, while there is one. */
function useMenus(
  language: Language,
  { api, may }: Readonly<{ api: string; may: MayChange }>,
  { drawers, done }: ReturnType<typeof useOpenDrawer>,
) {
  const t = useTranslator(language);
  const { say } = useToast();
  const { remove, dialog } = useRemoval(language, api, done);
  const taking = (select: () => void): MenuItems => [
    { label: t("prizes.remove"), icon: "trash", danger: true, select },
  ];
  const prizeMenu = ({ id, name }: Prize): MenuItems =>
    may.places
      ? taking(() =>
          remove({
            name: named(name, language),
            title: t("prizes.removeTitle"),
            body: t("prizes.removeBody"),
            action: t("prizes.remove"),
            path: `/rank-prizes/${id}`,
            says: t("office.prizeRemoved"),
          }),
        )
      : [];
  const itemMenu = (item: QuestItem): MenuItems => {
    const { id, name } = item;
    const ask = () =>
      remove({
        name: named(name, language),
        title: t("questItems.removeTitle"),
        body: t("office.itemRemoveBody"),
        action: t("prizes.remove"),
        path: `/quest-items/${id}`,
        says: t("office.itemRemoved"),
      });
    // What gives it is named with the way there: in its drawer.
    const lead = () => {
      if (drawers.editing !== id) {
        drawers.edit(id);
      }
      say(t("office.stillGivenBy", { names: givenBy(item, language) }));
    };
    return may.rest ? taking(linked(item) ? lead : ask) : [];
  };
  return { prizeMenu, itemMenu, dialog };
}

type Menus = ReturnType<typeof useMenus>;

const ACT_WORDS = {
  add: "studio.empty.rankPrizes.action",
  confirm: "results.confirm",
  settle: "results.settleNow",
  reveal: "results.reveal",
  handOver: "office.openDesk",
} as const satisfies Record<NonNullable<NextAct>, string>;

/** The page's name and its one button: the next thing to do. With nothing left to do, the way to the report. */
function Head({
  place,
  winners: { act, closing, results, waiting, may },
  drawers,
}: Readonly<{
  place: Place;
  winners: Winners;
  drawers: ReturnType<typeof useDrawerAddress>;
}>) {
  const { language } = place;
  const t = useTranslator(language);
  const { settling } = closing;
  const does = {
    add: drawers.add,
    confirm: closing.confirm,
    settle: closing.pay,
    reveal: () => drawers.edit(REVEAL),
    handOver: () => drawers.edit(DESK),
  } satisfies Record<NonNullable<NextAct>, () => void>;
  return (
    <PageHeader
      title={t("prizes.link")}
      primary={
        act === null ? (
          results?.state === "revealed" ? (
            <ButtonLink variant="primary" href={`${eventPages(place)}/analytics/report`}>
              {t("studio.menu.report")}
            </ButtonLink>
          ) : undefined
        ) : (
          <Button
            variant="primary"
            disabled={settling}
            aria-busy={settling}
            onClick={() => does[act]()}
          >
            {act === "add" ? <Icon name="plus" /> : null}
            {settling
              ? t("results.settling")
              : t(ACT_WORDS[act], { count: formatNumber(waiting, language) })}
          </Button>
        )
      }
      // The report and the list of who still waits change nothing; every other step does.
      primaryReads={act === null || act === "handOver"}
      menu={
        may.rest ? (
          <RowMenu
            language={language}
            title={t("prizes.link")}
            items={[explainItem(place, "prizes", t)]}
          />
        ) : undefined
      }
    />
  );
}

/** What wins: the prizes of the ranking, what quests give, and the rules of it all. */
function Prizes({
  language,
  winners: { api, reads, results, settings, items, code, may },
  drawers: { add, edit, editHref },
  menus: { prizeMenu, itemMenu },
}: Readonly<{
  language: Language;
  winners: Winners;
  drawers: ReturnType<typeof useDrawerAddress>;
  menus: Menus;
}>) {
  return (
    <>
      <Awaited language={language} read={reads.settings}>
        {settings === undefined ? null : (
          <RankPrizes
            language={language}
            api={api}
            settings={settings}
            results={results}
            locked={!may.places}
            hrefOf={may.names ? ({ id }) => editHref(id) : undefined}
            add={add}
            menuOf={prizeMenu}
          />
        )}
      </Awaited>
      <Awaited language={language} read={reads.items}>
        {items === undefined ? null : (
          <QuestItems
            language={language}
            items={items}
            hrefOf={may.rest ? ({ id }) => editHref(id) : undefined}
            add={may.items ? () => edit(NEW_ITEM) : undefined}
            menuOf={itemMenu}
          />
        )}
      </Awaited>
      {settings === undefined ? null : (
        <Rules
          language={language}
          rules={settings.rules}
          href={may.rest ? editHref(RULES) : undefined}
          page={rulesPage(settings, code, language)}
        />
      )}
    </>
  );
}

type Opens = Readonly<{
  place: Place;
  winners: Winners;
  menus: Menus;
  close: () => void;
  done: (says: string) => void;
}>;

/** A prize or an item. A new one may be the first thing the desk hands over, so its form asks where that desk stands. */
function OpenThing({
  place,
  opened,
  settings,
  winners: { api, may },
  menus: { prizeMenu, itemMenu },
  close,
  done,
}: Opens &
  Readonly<{
    opened: Extract<WinnersDrawer, { kind: "prize" | "item" }>;
    settings: PrizeSettings | undefined;
  }>) {
  const one = { language: place.language, api, close, done };
  if (opened.kind === "prize") {
    // A new one starts at the first free place, which is known once the prizes are.
    if (settings === undefined) {
      return null;
    }
    const { prize } = opened;
    const about = { ...one, prizes: settings.prizes, locked: !may.places };
    return prize === null ? (
      <WithDesk api={api}>
        {(desk) => <PrizeDrawer {...about} prize={null} desk={desk} menu={[]} />}
      </WithDesk>
    ) : (
      <PrizeDrawer key={prize.id} {...about} prize={prize} menu={prizeMenu(prize)} />
    );
  }
  const { item } = opened;
  const about = { ...one, pages: eventPages(place) };
  return item === null ? (
    <WithDesk api={api}>
      {(desk) => <ItemDrawer {...about} item={null} desk={desk} menu={[]} />}
    </WithDesk>
  ) : (
    <ItemDrawer key={item.id} {...about} item={item} menu={itemMenu(item)} />
  );
}

/** The one drawer the address names. */
function OpenDrawer({
  opened,
  revealed,
  ...rest
}: Opens & Readonly<{ opened: WinnersDrawer; revealed: () => void }>) {
  const { place, winners, close, done } = rest;
  const { api, results, settings } = winners;
  const one = { language: place.language, api, close };
  switch (opened.kind) {
    case "rules":
      return settings === undefined ? null : (
        <RulesDrawer {...one} rules={settings.rules} done={done} />
      );
    case "reveal":
      return results === undefined ? null : (
        <RevealDrawer {...one} pages={eventPages(place)} results={results} done={revealed} />
      );
    case "desk":
      return results === undefined ? null : (
        <DeskDrawer {...one} pages={eventPages(place)} results={results} />
      );
    default:
      return <OpenThing {...rest} opened={opened} settings={settings} />;
  }
}

/**
 * Winners and results (T-214: FR-519 to FR-522, FR-1719). While the event is to come: the prizes for the places of the
 * ranking, what quests give, and the rules. Then the places as they are, and once it is over the three steps that close it,
 * one button at a time: confirm, reveal, hand over.
 */
export function ResultsPage(place: Place) {
  const { language } = place;
  const winners = useWinners(place);
  const { api, reads, results, may, closing } = winners;
  const drawer = useOpenDrawer(winners);
  const { drawers, opened, answered, done } = drawer;
  const menus = useMenus(language, { api, may }, drawer);
  const { owner, stage } = useStage();
  const [moment, setMoment] = useState(false);
  return (
    <Stack>
      <Head place={place} winners={winners} drawers={drawers} />
      {stage === "before" ? null : (
        <Awaited language={language} read={reads.results}>
          {results === undefined ? null : (
            <>
              <StepsLine language={language} results={results} owner={owner} />
              <Places language={language} results={results} cases={`${eventPages(place)}/flags`} />
            </>
          )}
        </Awaited>
      )}
      <Prizes language={language} winners={winners} drawers={drawers} menus={menus} />
      {opened === null ? null : (
        <OpenDrawer
          place={place}
          winners={winners}
          opened={opened}
          menus={menus}
          close={drawers.close}
          done={done}
          revealed={() => answered({ after: () => setMoment(true) })}
        />
      )}
      {moment && results !== undefined ? (
        <Moment language={language} places={results.places} close={() => setMoment(false)} />
      ) : null}
      {closing.dialog}
      {menus.dialog}
    </Stack>
  );
}
