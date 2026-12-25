"use client";

import {
  HOME_BLOCKS,
  HOME_CARDS_MAX,
  HOME_PROTECTED,
  homeBlocks,
  isCardKey,
  isListed,
  type EventLayout,
  type HomeBlock,
  type HomeCard,
  type HomeKey,
  type MessageKey,
} from "@questify/shared";
import { useId, type ReactNode } from "react";
import { HomeWords } from "#src/components/design/ContentPanels.tsx";
import { useDesign } from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { OffChip, featureOnIn } from "#src/components/design/OffChip.tsx";
import {
  OrderList,
  ShownSwitch,
  editorId,
  type Opened,
  type OrderItem,
} from "#src/components/design/OrderList.tsx";
import { HOME_WRITTEN } from "#src/components/HomeContentEditor.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { WEB_ART } from "#src/lib/art-names.ts";
import { inLayout } from "#src/lib/design-draft.ts";
import { focusFieldIn } from "#src/lib/focus-field.ts";
import {
  addCard,
  canAddCard,
  homeLabel,
  isUnwritten,
  newCardId,
  newCountdownCard,
  newTextCard,
  removeCard,
  tomorrowOnTheHour,
} from "#src/lib/home-content-editor.ts";
import { listedHome, moveInHome, setShown } from "#src/lib/layout-editor.ts";
import { Button } from "#src/ui/Button.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { FieldGroup } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { Toolbar } from "#src/ui/Section.tsx";

const HOME = { screen: "home" } as const;

/** What a block is called where its place is fixed, when that says it better than its name in the list did. */
const IN_ITS_PLACE: Readonly<Partial<Record<HomeBlock, MessageKey>>> = {
  upNext: "design.suggest",
  standing: "design.pointsAndRank",
  prizes: "design.prizesAndAnswers",
};

const showing =
  (key: HomeKey, shown: boolean) =>
  (layout: EventLayout): EventLayout => ({
    ...layout,
    home: setShown(layout.home, key, shown, HOME_PROTECTED),
  });

/**
 * What stands before the organizer's list, the same for every event: the town, and right under it what is the player's own.
 * Some of it can be turned off, none of it moves.
 */
function AlwaysFirst() {
  const { language, draft, change } = useDesign();
  const t = useTranslator(language);
  const { hidden } = draft.layout.home;
  const row = (title: string, shown: ReactNode) => (
    <ListRow key={title} tight language={language} title={title} action={shown} menuRoom />
  );
  const town = t("design.nameAndLanterns");
  return (
    <FieldGroup legend={t("design.alwaysFirst")}>
      <img className={styles.sky} src={WEB_ART["town-day"]} alt="" width={960} height={600} />
      <List label={t("design.alwaysFirst")}>
        {row(town, <ShownSwitch title={town} shown locked />)}
        {HOME_BLOCKS.filter(({ block }) => !isListed(block)).map((entry) => {
          const name = t(IN_ITS_PLACE[entry.block] ?? entry.title);
          return row(
            name,
            <ShownSwitch
              title={name}
              shown={!hidden.includes(entry.block)}
              locked={entry.protected}
              show={(shown) => change(inLayout(showing(entry.block, shown)), HOME)}
            />,
          );
        })}
      </List>
    </FieldGroup>
  );
}

/** Cards of the organizer's own. A new one stands at the end of Home with its words open. */
function AddCards({ list, edit }: Readonly<{ list: string; edit: Opened["edit"] }>) {
  const { language, draft, change } = useDesign();
  const t = useTranslator(language);
  const room = canAddCard(draft.layout);
  const add = (card: HomeCard) => {
    const key = `card:${card.id}`;
    change(
      inLayout((layout) => addCard(layout, card)),
      HOME,
    );
    edit(key);
    focusFieldIn(() => document.getElementById(editorId(list, key)));
  };
  return (
    <Toolbar>
      <Button disabled={!room} onClick={() => add(newTextCard(newCardId()))}>
        <Icon name="plus" />
        {t("layout.addText")}
      </Button>
      <Button
        disabled={!room}
        onClick={() => add(newCountdownCard(newCardId(), tomorrowOnTheHour(Date.now())))}
      >
        <Icon name="plus" />
        {t("layout.addCountdown")}
      </Button>
      {room ? null : <Muted>{t("layout.cardsFull", { max: HOME_CARDS_MAX })}</Muted>}
    </Toolbar>
  );
}

/** Taking away what the organizer made, after a question: a card, or the words of the extra page. */
function useRemove({ open, edit }: Opened) {
  const { language, draft, change } = useDesign();
  const t = useTranslator(language);
  const { ask, dialog } = useConfirmation(language);
  const asking =
    (key: HomeKey, title: MessageKey, body: MessageKey, next: typeof removeCard) => () =>
      ask({
        title: t(title),
        body: t(body),
        confirmLabel: t("layout.removeConfirm"),
        tone: "danger",
        run: () => {
          change(
            inLayout((layout) => next(layout, key.slice("card:".length))),
            HOME,
          );
          if (open === key) edit(null);
        },
      });
  const removeOf = (key: HomeKey): (() => void) | undefined => {
    if (isCardKey(key)) {
      return asking(key, "layout.removeTitle", "layout.removeBody", removeCard);
    }
    return key === "page" && draft.layout.content.page !== null
      ? asking(key, "layout.page.removeTitle", "layout.page.removeBody", (layout) => ({
          ...layout,
          content: { ...layout.content, page: null },
        }))
      : undefined;
  };
  return { removeOf, dialog };
}

const isWritten = (key: HomeKey): boolean =>
  isCardKey(key) || HOME_WRITTEN.some((block) => block === key);

/** The list under what is always first, in the organizer's order, with the words of each block in place. */
function YourOrder({ open, edit }: Opened) {
  const { language, source, draft, change } = useDesign();
  const t = useTranslator(language);
  const id = useId();
  const { removeOf, dialog } = useRemove({ open, edit });
  const { home, content } = draft.layout;
  const on = featureOnIn(source);
  const items = listedHome(home).map((key): OrderItem<HomeKey> => ({
    key,
    title: homeLabel(key, content, language, t),
    shown: !home.hidden.includes(key),
    locked: HOME_PROTECTED.has(key as HomeBlock),
    note: <OffChip off={homeBlocks(on, [key]).length === 0} />,
    empty: isUnwritten(key, content),
    editor: isWritten(key) ? <HomeWords block={key} /> : undefined,
    remove: removeOf(key),
  }));
  return (
    <FieldGroup legend={t("design.yourOrder")}>
      <OrderList
        id={id}
        label={t("design.yourOrder")}
        items={items}
        open={open}
        edit={edit}
        show={(key, shown) => change(inLayout(showing(key, shown)), HOME)}
        move={(key, place) =>
          change(
            inLayout((layout) => ({ ...layout, home: moveInHome(layout.home, key, place) })),
            HOME,
          )
        }
      />
      <AddCards list={id} edit={edit} />
      {dialog}
    </FieldGroup>
  );
}

/** Home as the app draws it: what is always first, then the list in the organizer's order (FR-1749). */
export function HomeOrder(opened: Opened): ReactNode {
  const t = useTranslator(useDesign().language);
  return (
    <FieldGroup legend={t("layout.home")}>
      <AlwaysFirst />
      <YourOrder {...opened} />
    </FieldGroup>
  );
}
