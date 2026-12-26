"use client";

import { parseComposedConfig } from "@questify/shared";
import { HoldsScope } from "#src/components/HeldNotice.tsx";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi, eventPages, useSeesCodes } from "#src/components/organizer/EventScope.tsx";
import { explainItem } from "#src/components/organizer/explain-item.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { OpenDrawer } from "#src/components/quests/OpenDrawer.tsx";
import { Trail } from "#src/components/quests/Trail.tsx";
import { TrailTools, useTrailFilter } from "#src/components/quests/TrailTools.tsx";
import { useMoves } from "#src/components/quests/use-moves.tsx";
import { useQuestMenus, type QuestMenus } from "#src/components/quests/use-quest-menus.tsx";
import { useTrail, type TrailRead } from "#src/components/quests/use-trail.ts";
import { QuestScoresScope } from "#src/components/QuestScoreBadge.tsx";
import { SponsorBadgesScope } from "#src/components/SponsorBadge.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { signHref } from "#src/lib/qr-codes.ts";
import {
  NEW_STAGE,
  QUEST_ADDRESS,
  asksToOpen,
  namedQuest,
  openOn,
  type QuestAddress,
} from "#src/lib/quest-open.ts";
import { foundOn, trailKeys, trailShows, type TrailQuest } from "#src/lib/quest-trail.ts";
import { textFor, type CategoryView, type QuestView } from "#src/lib/quests.ts";
import { useOpening } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { NoMatch } from "#src/ui/ListToolbar.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

const CONFIG = "/v1/config";

/** Whether the platform lets quests check in at a spot (ruling R16); until that is known, it does not. */
const locationIn = (body: unknown): boolean | undefined => {
  const parsed = parseComposedConfig(body);
  return parsed?.ok === true
    ? parsed.config.features["locationQuests"]?.enabled === true
    : undefined;
};

const NO_STAGES: readonly CategoryView[] = [];

/** The quest and the stage the address names, and the drawer it opens; an address that names nothing here is dropped. */
function useOpenDrawer({ list, rows, stage: time, read: { refresh } }: TrailRead) {
  const address = useOpening<QuestAddress>(QUEST_ADDRESS);
  const { say } = useToast();
  const { read, close } = address;
  const stages = list?.categories ?? NO_STAGES;
  const quests: readonly QuestView[] = rows.map(({ quest }) => quest);
  const quest = useOpened(quests, namedQuest(read));
  const stage = useOpened(stages, read("stage"));
  const opened = list === undefined ? null : openOn(read, { stages, quest, stage, time });
  const answered = useAnswered(opened !== null, close);
  useDropDeadLink(list !== undefined && opened === null && asksToOpen(read), close);
  return {
    address,
    stages,
    opened,
    /** The trail is read again first: a quest opened right after it was saved shows what was saved. */
    done: (says: string) =>
      void refresh().then(() => (opened === null ? say(says) : answered({ says, settled: true }))),
  };
}

/** The page's name, one more quest, and the way to the printed codes. */
function Head({ place, add }: Readonly<{ place: Place; add: (() => void) | undefined }>) {
  const { language } = place;
  const t = useTranslator(language);
  const sees = useSeesCodes();
  return (
    <PageHeader
      title={t("quests.title")}
      primary={
        add === undefined ? undefined : (
          <Button variant="primary" onClick={add}>
            <Icon name="plus" />
            {t("quests.addQuest")}
          </Button>
        )
      }
      menu={
        <RowMenu
          language={language}
          title={t("quests.title")}
          items={[
            sees && {
              label: t("codes.title"),
              icon: "printer",
              href: `${eventPages(place)}/codes`,
            },
            add === undefined ? null : explainItem(place, "quests", t),
          ]}
        />
      }
    />
  );
}

type Drawers = ReturnType<typeof useOpenDrawer>;

type TrailPart = Readonly<{ place: Place; trail: TrailRead; drawers: Drawers; menus: QuestMenus }>;

/**
 * What the trail leads to. Once the event is over nothing on it opens; where it can only be read nothing is added and
 * nothing moves.
 */
function useWays(address: Drawers["address"], over: boolean) {
  const changes = !useReadOnly() && !over;
  return {
    changes,
    questHref: ({ quest }: TrailQuest) => (over ? undefined : address.href({ edit: quest.id })),
    stageHref: ({ id }: CategoryView) => (over ? undefined : address.href({ stage: id })),
    add: changes ? ({ id }: CategoryView) => address.open({ new: "1", in: id }) : undefined,
    addStage: changes ? () => address.open({ stage: NEW_STAGE }) : undefined,
  };
}

/** The order of the trail, and what moves in it. */
function useTrailMoves(
  place: Place,
  { rows, stage, read }: TrailRead,
  stages: readonly CategoryView[],
) {
  const { language } = place;
  return useMoves({
    language,
    api: eventApi(place),
    keys: trailKeys(stages),
    refresh: read.refresh,
    live: stage === "live",
    nameOf: (id) => {
      const one = rows.find(({ quest }) => quest.id === id);
      return one === undefined ? "" : textFor(one.quest.title, language);
    },
  });
}

/**
 * The trail with what narrows it. While something does, or something is on its way, its order stands still. Over a `bare`
 * one stands that there is no quest yet, and the way to the first: its stage says neither again.
 */
function Quests({
  place,
  trail,
  drawers: { address, stages },
  menus,
  bare,
}: TrailPart & Readonly<{ bare: boolean }>) {
  const { language } = place;
  const { rows, stage: time } = trail;
  const ways = useWays(address, time === "over");
  const sees = useSeesCodes();
  const list = useTrailFilter(bare);
  const found = foundOn(list.query, rows, stages);
  const shown = found.filter((one) => trailShows(list.show, one));
  const moves = useTrailMoves(place, trail, stages);
  return (
    <>
      <TrailTools
        language={language}
        list={list}
        total={rows.length}
        found={found}
        stages={stages}
        addStage={ways.addStage}
      />
      {shown.length === 0 && list.active ? (
        <NoMatch language={language} list={list} />
      ) : (
        <Trail
          language={language}
          stages={stages}
          shown={shown}
          narrowed={list.active}
          moves={moves}
          moving={ways.changes && !list.active && !moves.busy}
          parts={{
            bare,
            current: address.read("edit"),
            questHref: ways.questHref,
            codeHref: ({ quest }) => (sees ? signHref(eventPages(place), quest.id) : undefined),
            stageHref: ways.stageHref,
            add: bare ? undefined : ways.add,
            addStage: ways.addStage,
            nextStep: menus.nextStep,
            questMenu: menus.questMenu,
            stageMenu: menus.stageMenu,
          }}
        />
      )}
      {moves.dialog}
    </>
  );
}

/**
 * What stands under the page's head: the trail, and before its first quest the way to that one over it. The stage every
 * event begins with is there from the start, to name it and set its rules, or to add another.
 */
function Body({ add, ...part }: TrailPart & Readonly<{ add: (() => void) | undefined }>) {
  const { place, trail, drawers } = part;
  const t = useTranslator(place.language);
  const bare = trail.rows.length === 0 && drawers.stages.length < 2;
  return (
    <>
      {bare ? (
        <StateView
          art="guide-lantern"
          title={t("studio.empty.quests")}
          action={<FirstAction onClick={add}>{t("studio.empty.quests.action")}</FirstAction>}
        />
      ) : null}
      {bare && add === undefined ? null : <Quests {...part} bare={bare} />}
    </>
  );
}

function Page(place: Place) {
  const { language } = place;
  const trail = useTrail(place);
  const { read, list, rows, stage: time, featureOn } = trail;
  const drawers = useOpenDrawer(trail);
  const { address, stages, opened, done } = drawers;
  const { state: location } = useEventRead(CONFIG, locationIn, CONFIG);
  const menus = useQuestMenus({ place, address, stages, rows, time, done });
  const add = time === "over" ? undefined : () => address.open({ new: "1" });
  const around = {
    stages,
    photos: list?.photos === true,
    locationOn: location.kind === "ready" && location.value,
    featureOn,
  };
  return (
    <Stack>
      <Head place={place} add={add} />
      <Awaited language={language} read={read}>
        <Body place={place} trail={trail} drawers={drawers} menus={menus} add={add} />
      </Awaited>
      {opened === null ? null : (
        <OpenDrawer
          place={place}
          opened={opened}
          rows={rows}
          around={around}
          time={time}
          menus={menus}
          close={address.close}
          done={done}
        />
      )}
      {menus.dialogs}
    </Stack>
  );
}

/**
 * The event's quests (OD-30, OD-31): the trail players walk, stage by stage, with what is ready, what is hidden and what
 * is still to finish. A quest, a stage, and what came of a quest each open in a drawer that has its own address.
 */
export function QuestsPage(place: Place) {
  return (
    <SponsorBadgesScope {...place}>
      <QuestScoresScope {...place}>
        <HoldsScope {...place}>
          <Page {...place} />
        </HoldsScope>
      </QuestScoresScope>
    </SponsorBadgesScope>
  );
}
