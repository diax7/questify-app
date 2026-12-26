"use client";

import type { ReactNode } from "react";
import { eventApi, eventPages, useSeesCodes } from "#src/components/organizer/EventScope.tsx";
import type { Place } from "#src/components/quests/ItemSelect.tsx";
import { useAskedChange } from "#src/components/quests/use-asked-change.ts";
import { useQuestRemoval } from "#src/components/quests/use-quest-removal.tsx";
import { useStageHint } from "#src/components/quests/use-stage-hint.ts";
import { useStageRemoval } from "#src/components/quests/use-stage-removal.tsx";
import { actionLabel, useRoomActions } from "#src/components/run/use-room-actions.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { signHref } from "#src/lib/qr-codes.ts";
import type { QuestAddress } from "#src/lib/quest-open.ts";
import type { TrailQuest } from "#src/lib/quest-trail.ts";
import { textFor, type CategoryView } from "#src/lib/quests.ts";
import { takesAway, type RoomStage } from "#src/lib/room.ts";
import { signsOf } from "#src/lib/scan-places.ts";
import type { useOpening } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import type { MenuItem, MenuItems } from "#src/ui/Menu.tsx";

type Address = ReturnType<typeof useOpening<QuestAddress>>;

type Input = Readonly<{
  place: Place;
  address: Address;
  stages: readonly CategoryView[];
  rows: readonly TrailQuest[];
  time: RoomStage;
  /** Hears what to say after something was deleted. */
  done: (says: string) => void;
}>;

/** What stands behind a drawer's address; from inside another drawer it is a link, which asks about unsaved edits. */
const opens = (
  address: Address,
  inside: boolean,
  values: Parameters<Address["open"]>[0],
  item: Pick<MenuItem, "label" | "icon">,
): MenuItem =>
  inside
    ? { ...item, href: address.href(values) }
    : { ...item, reads: true, select: () => address.open(values) };

/**
 * What came of a quest: the votes of a vote, the answers of a survey, the tags of a scan. A tag stays on its wall when the
 * quest stops taking it, so the way to the tags does not depend on that.
 */
function useAboutItems({ place, address, time }: Input) {
  const t = useTranslator(place.language);
  return ({ quest: { id, type } }: TrailQuest, inside: boolean): MenuItems => [
    type === "vote" &&
      opens(address, inside, { votes: id }, { label: t("quests.vote.results"), icon: "chart" }),
    type === "survey" &&
      opens(address, inside, { answers: id }, { label: t("quests.survey.results"), icon: "chart" }),
    type === "scan_qr" &&
      time !== "over" &&
      opens(address, inside, { tags: id }, { label: t("tags.title"), icon: "phone" }),
  ];
}

/** Everything about a quest that is not in its form, and the questions some of it asks first. */
function useQuestItems(input: Input) {
  const { place, address, rows, time, done } = input;
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const live = time === "live";
  const asked = useAskedChange(language, api, live);
  const removal = useQuestRemoval(language, api, live, done);
  const room = useRoomActions(language, api, {});
  const about = useAboutItems(input);
  const sees = useSeesCodes();
  const pinned = rows.find((one) => one.pinned)?.quest.id ?? null;

  const seen = ({ quest: { id, visible } }: TrailQuest): MenuItem => {
    const now = { method: "PATCH", path: `/quests/${id}` } as const;
    return {
      label: t(visible ? "quests.hide" : "quests.show"),
      icon: visible ? "eyeOff" : "eye",
      select: () =>
        asked.apply({ ...now, payload: { visible: !visible } }, { ...now, payload: { visible } }),
    };
  };
  const pin = ({ quest, pinned: on }: TrailQuest): MenuItem => ({
    label: t(on ? "liveOps.unpin" : "quests.pin"),
    icon: "pin",
    select: () => void room.pin(on ? null : quest.id, pinned),
  });
  /** What only the row offers: the quest's own drawer has a form for the first, and one more for the second. */
  const ofRow = (one: TrailQuest): Readonly<{ first: MenuItems; last: MenuItems }> => ({
    first: [one.flash === null && one.poll === null && seen(one)],
    last: [
      {
        label: t("editors.trail.duplicate"),
        icon: "copy",
        select: () => address.open({ new: "1", like: one.quest.id }),
      },
    ],
  });
  /** `inside` is the menu of the quest's own drawer. */
  const menu = (one: TrailQuest, inside = false): MenuItems => {
    if (time === "over") {
      return about(one, inside);
    }
    const { quest, pins } = one;
    const { first, last } = inside ? { first: [], last: [] } : ofRow(one);
    return [
      ...first,
      pins && pin(one),
      sees &&
        signsOf(quest) > 0 && {
          label: t("editors.trail.qr"),
          icon: "scan",
          href: signHref(eventPages(place), quest.id),
        },
      ...about(one, inside),
      ...last,
      {
        label: t("quests.delete"),
        icon: "trash",
        danger: true,
        select: () => removal.remove(quest),
      },
    ];
  };
  /** The next step of a quest with a clock of its own: launch it, end it, send or close its poll. */
  const nextStep = ({ quest, first }: TrailQuest): ReactNode => {
    if (first === null) {
      return undefined;
    }
    const label = t(actionLabel(first));
    return (
      <Button
        changes
        size="sm"
        variant={takesAway(first) ? "danger" : "secondary"}
        disabled={room.busy}
        aria-label={t("liveOps.rowAction", { action: label, name: textFor(quest.title, language) })}
        onClick={() => room.act(first, quest)}
      >
        {label}
      </Button>
    );
  };
  return {
    menu,
    nextStep,
    room,
    dialogs: (
      <>
        {asked.dialog}
        {removal.dialogs}
        {room.dialogs}
      </>
    ),
  };
}

/** The stages in this order. */
const inOrder = (ids: readonly string[]) =>
  ({ method: "PUT", path: "/categories/order", payload: { ids } }) as const;

/** What can be done with a whole stage. The order of the stages is changed here: only quests are carried by hand. */
function useStageItems({ place, address, stages, time, done }: Input) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const live = time === "live";
  const asked = useAskedChange(language, api, live);
  const removal = useStageRemoval({ language, api, live, stages, done });
  const hint = useStageHint(language, api, live);
  const sees = useSeesCodes();
  const ids = stages.map(({ id }) => id);

  const move = (at: number, by: -1 | 1) => () => {
    const order = ids.with(at, ids[at + by] ?? "").with(at + by, ids[at] ?? "");
    asked.apply(inOrder(order), inOrder(ids));
  };
  /** What only the band on the trail offers: its settings, and its place among the others. */
  const ofBand = (id: string): MenuItems => {
    const at = ids.indexOf(id);
    return [
      { label: t("quests.edit"), icon: "edit", select: () => address.open({ stage: id }) },
      at > 0 && { label: t("design.up"), icon: "arrowUp", select: move(at, -1) },
      at < ids.length - 1 && { label: t("design.down"), icon: "arrowDown", select: move(at, 1) },
    ];
  };
  /** A hidden stage is found by its secret code, or by a hint. */
  const ofHidden = (stage: CategoryView): MenuItems => [
    { label: t("quests.hint.send"), icon: "megaphone", select: () => hint.hint(stage) },
    sees && {
      label: t("editors.trail.secret"),
      icon: "scan",
      href: signHref(eventPages(place), stage.id),
    },
  ];
  /** `inside` is the menu of the stage's own drawer. */
  const menu = (stage: CategoryView, inside = false): MenuItems =>
    time === "over"
      ? []
      : [
          ...(inside ? [] : ofBand(stage.id)),
          ...(stage.hidden ? ofHidden(stage) : []),
          stages.length > 1 && {
            label: t("quests.deleteCategory"),
            icon: "trash",
            danger: true,
            select: () => removal.remove(stage),
          },
        ];
  return {
    menu,
    dialogs: (
      <>
        {asked.dialog}
        {removal.dialogs}
        {hint.dialog}
      </>
    ),
  };
}

/** The menus of the page's rows and drawers, the next step of a quest, and the questions they ask. */
export function useQuestMenus(input: Input) {
  const quests = useQuestItems(input);
  const stages = useStageItems(input);
  return {
    questMenu: quests.menu,
    nextStep: quests.nextStep,
    room: quests.room,
    stageMenu: stages.menu,
    dialogs: (
      <>
        {quests.dialogs}
        {stages.dialogs}
      </>
    ),
  };
}

export type QuestMenus = ReturnType<typeof useQuestMenus>;
