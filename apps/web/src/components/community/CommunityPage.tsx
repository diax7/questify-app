"use client";

import { formatNumber } from "@questify/shared";
import { Fragment } from "react";
import { GoalDrawer } from "#src/components/community/GoalDrawer.tsx";
import { GoalRoad } from "#src/components/community/GoalRoad.tsx";
import { GoalRow } from "#src/components/community/GoalRow.tsx";
import { useGoals } from "#src/components/community/use-goals.ts";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { Awaited, allOf } from "#src/components/organizer/Awaited.tsx";
import { eventApi, eventPages, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useRemoval } from "#src/components/organizer/use-removal.tsx";
import { useStage } from "#src/components/organizer/use-stage.ts";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { Goal } from "#src/lib/community.ts";
import { isSwitchedOn, readEventLayers } from "#src/lib/event-layers.ts";
import { MAX_GOALS, type GoalAround } from "#src/lib/goal-form.ts";
import {
  GOAL_ADDRESS,
  asksForGoal,
  goalToOpen,
  namedGoal,
  type GoalAddress,
} from "#src/lib/goal-open.ts";
import { readTrail } from "#src/lib/quest-trail.ts";
import { textFor, type CategoryView } from "#src/lib/quests.ts";
import { readShelf } from "#src/lib/reward-shelf.ts";
import { rewardNameIn } from "#src/lib/rewards.ts";
import { useNow } from "#src/lib/use-now.ts";
import { useOpening } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List } from "#src/ui/ListRow.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

const NO_STAGES: readonly CategoryView[] = [];

/** While the event itself could not be read, its times set no limit here: the server knows them and says so. */
const NO_LIMIT = { startsAt: "1970-01-01T00:00:00.000Z", endsAt: "9999-12-31T00:00:00.000Z" };

/** What the goals stand in: the event's stages and quests, what is on its shelf, and whether goals are switched on. */
function useSurroundings(place: Place) {
  const { language } = place;
  const api = eventApi(place);
  const trail = useEventRead(`${api}/quests`, readTrail, api);
  const { state: shelf } = useEventRead(`${api}/rewards`, readShelf, api);
  const { state: layers } = useEventRead(`${api}/features`, readEventLayers, api);
  return {
    trail,
    stages: trail.state.kind === "ready" ? trail.state.value.categories : NO_STAGES,
    prizes: (shelf.kind === "ready" ? shelf.value.rewards : []).map((reward) => ({
      id: reward.id,
      name: rewardNameIn(reward, language),
    })),
    on: isSwitchedOn(layers.kind === "ready" ? layers.value : undefined, "community"),
  };
}

/** The page's name, one more goal, and the way to the event's switch while goals are off. */
function Head({
  place,
  on,
  add,
}: Readonly<{ place: Place; on: boolean; add: (() => void) | undefined }>) {
  const { language } = place;
  const t = useTranslator(language);
  const { owner } = useStage();
  return (
    <PageHeader
      title={t("community.page.title")}
      info={infoTip(t, "community.page.intro")}
      {...(on ? {} : { state: <Badge>{t("studio.state.off")}</Badge> })}
      primary={
        add === undefined ? undefined : (
          <Button variant="primary" onClick={add}>
            <Icon name="plus" />
            {t("studio.empty.community.action")}
          </Button>
        )
      }
      menu={
        <RowMenu
          language={language}
          title={t("community.page.title")}
          items={[
            !on &&
              owner &&
              add !== undefined && {
                label: t("studio.menu.features"),
                icon: "sliders",
                href: `${eventPages(place)}/features`,
              },
          ]}
        />
      }
    />
  );
}

/** Every goal with the way everybody goes under it; with none yet, the way to the first one. */
function Goals({
  place,
  goals,
  stages,
  current,
  add,
  hrefOf,
  menuOf,
}: Readonly<{
  place: Place;
  goals: readonly Goal[];
  stages: readonly CategoryView[];
  current: string | null;
  add: (() => void) | undefined;
  hrefOf: (goal: Goal) => string | undefined;
  menuOf: (goal: Goal) => MenuItems;
}>) {
  const { language } = place;
  const t = useTranslator(language);
  const now = useNow() ?? 0;
  return goals.length === 0 ? (
    <StateView
      art="flag-up"
      title={t("studio.empty.community")}
      action={<FirstAction onClick={add}>{t("studio.empty.community.action")}</FirstAction>}
    />
  ) : (
    <List label={t("community.page.title")}>
      {goals.map((goal) => (
        <Fragment key={goal.id}>
          <GoalRow
            language={language}
            goal={goal}
            stages={stages}
            now={now}
            current={goal.id === current}
            href={hrefOf(goal)}
            menu={menuOf(goal)}
          />
          <GoalRoad language={language} goal={goal} />
        </Fragment>
      ))}
    </List>
  );
}

/** The goal the address opens, what follows its answer, and what can be done with each goal. Nothing once the event is over. */
function useDrawers(place: Place, { read, goals }: ReturnType<typeof useGoals>, over: boolean) {
  const { language } = place;
  const t = useTranslator(language);
  const { say } = useToast();
  const address = useOpening<GoalAddress>(GOAL_ADDRESS);
  const named = useOpened(goals, namedGoal(address.read));
  const start = over ? null : goalToOpen(address.read, named);
  const answered = useAnswered(start !== null, address.close);
  const dead = read.state.kind === "ready" && start === null && asksForGoal(address.read);
  useDropDeadLink(dead, address.close);
  /** The goals are read again first: one opened right after it was saved shows what was saved. */
  const done = (says: string) =>
    void read
      .refresh()
      .then(() => (start === null ? say(says) : answered({ says, settled: true })));
  const { remove, dialog } = useRemoval(language, eventApi(place), done);
  const openNew = (values: Readonly<Partial<Record<GoalAddress, string>>>) =>
    goals.length < MAX_GOALS
      ? address.open({ new: "1", ...values })
      : say(t("editors.goal.most", { most: formatNumber(MAX_GOALS, language) }));
  /** `inside` is the menu of the goal's own drawer. A goal that has started stays: people have worked on it. */
  const menuOf = (goal: Goal, inside = false): MenuItems =>
    over
      ? []
      : [
          !inside && {
            label: t("editors.trail.duplicate"),
            icon: "copy",
            select: () => openNew({ like: goal.id }),
          },
          !goal.started && {
            label: t("studio.row.delete"),
            icon: "trash",
            danger: true,
            select: () =>
              remove({
                name: textFor(goal.title, language),
                title: t("community.page.deleteTitle"),
                body: t("community.page.deleteBody"),
                action: t("studio.row.delete"),
                path: `/community-goals/${goal.id}`,
                says: t("studio.toast.deleted"),
              }),
          },
        ];
  return {
    address,
    start,
    /** The goal that is open, by its id. */
    current: start?.goal?.id ?? null,
    done,
    dialog,
    menuOf,
    add: over ? undefined : () => openNew({}),
    hrefOf: ({ id }: Goal) => (over ? undefined : address.href({ edit: id })),
  };
}

/** The event around the goal that is open: its times, its stages and its other goals. */
function useAround(
  goals: readonly Goal[],
  stages: readonly CategoryView[],
  current: string | null,
): GoalAround {
  const facts = useEventInfo()?.facts;
  const zone = useEventZone();
  return {
    zone,
    startsAt: facts?.startsAt ?? NO_LIMIT.startsAt,
    endsAt: facts?.endsAt ?? NO_LIMIT.endsAt,
    others: goals.filter(({ id }) => id !== current),
    stages,
  };
}

/**
 * The event's community goals (T-306b, OD-33): what runs now, what comes next and what is over, each with the way
 * everybody goes together: how far they are, and what every milestone gives. A goal opens in a drawer with the player's
 * Home beside it.
 */
export function CommunityPage(place: Place) {
  const { language } = place;
  const over = useStage().stage === "over";
  const found = useGoals(eventApi(place));
  const { trail, stages, prizes, on } = useSurroundings(place);
  const drawers = useDrawers(place, found, over);
  const { address, start, current, menuOf, add } = drawers;
  const around = useAround(found.goals, stages, current);
  const needs = allOf(found.read, trail);
  return (
    <Stack>
      <Head place={place} on={on} add={add} />
      <Awaited language={language} read={needs}>
        <Goals
          place={place}
          goals={found.goals}
          stages={stages}
          current={current}
          add={add}
          hrefOf={drawers.hrefOf}
          menuOf={menuOf}
        />
      </Awaited>
      {start === null || needs.state.kind !== "ready" ? null : (
        <GoalDrawer
          key={`${current} ${start.like?.id}`}
          {...place}
          start={start}
          around={around}
          prizes={prizes}
          menu={start.goal === null ? [] : menuOf(start.goal, true)}
          close={address.close}
          done={drawers.done}
        />
      )}
      {drawers.dialog}
    </Stack>
  );
}
