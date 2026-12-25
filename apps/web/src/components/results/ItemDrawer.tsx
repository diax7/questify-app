"use client";

import { formatNumber, type Language, type MessageKey } from "@questify/shared";
import { useState } from "react";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useSteps, type SendStep } from "#src/components/organizer/use-steps.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { ThingTexts } from "#src/components/results/ThingTexts.tsx";
import { DeskPlace, sendDeskPlace, type Desk } from "#src/components/results/WithDesk.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { dayTime } from "#src/lib/clock.ts";
import { handleOf } from "#src/lib/players.ts";
import {
  ITEM_STOCK_MOST,
  isEmptyThing,
  itemBody,
  itemProblems,
  itemTyped,
  refusedPrize,
  refusedStock,
  type ItemField,
  type ItemTyped,
} from "#src/lib/prize-form.ts";
import { named } from "#src/lib/prizes.ts";
import { questItemMissesOf, type QuestItem, type QuestItemMiss } from "#src/lib/quest-items.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { useNow } from "#src/lib/use-now.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** So many of those who came too late are shown before "View more". */
const FIRST = 10;

const WHY = {
  out_of_stock: "questItems.reason.outOfStock",
  claim_closed: "questItems.reason.claimClosed",
} as const satisfies Record<QuestItemMiss["reason"], MessageKey>;

/** What gives the item: the way to each, because it can only be taken off there. */
function GivenBy({
  language,
  item: { quests, categories },
  pages,
}: Readonly<{ language: Language; item: QuestItem; pages: string }>) {
  const t = useTranslator(language);
  const sources = [
    ...quests.map((quest) => ({ ...quest, href: `${pages}/quests?edit=${quest.id}` })),
    ...categories.map((stage) => ({ ...stage, href: `${pages}/quests?stage=${stage.id}` })),
  ];
  return sources.length === 0 ? null : (
    <DrawerPart title={t("office.givenBy")}>
      <List>
        {sources.map(({ id, name, href }) => (
          <ListRow key={id} language={language} title={named(name, language)} href={href} />
        ))}
      </List>
    </DrawerPart>
  );
}

/** Who got the points only (FR-1617), because nothing was left or the desk had closed by then. */
function Missed({
  language,
  api,
  item: { id, missed },
}: Readonly<{ language: Language; api: string; item: QuestItem }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const now = useNow();
  const [all, setAll] = useState(false);
  const read = useEventRead(`${api}/quest-items/${id}/misses`, questItemMissesOf, api);
  const misses = read.state.kind === "ready" ? read.state.value : [];
  return (
    <DrawerPart title={t("questItems.missed", { count: formatNumber(missed, language) })}>
      <Awaited language={language} read={read}>
        <List>
          {misses.slice(0, all ? undefined : FIRST).map((miss) => (
            <ListRow
              key={`${miss.at} ${miss.username ?? ""}`}
              language={language}
              picture={
                <Avatar
                  name={miss.avatar}
                  frame={miss.frame}
                  username={miss.username ?? ""}
                  size={44}
                />
              }
              title={handleOf(miss.username, language)}
              facts={[
                named(miss.sourceName, language),
                t(WHY[miss.reason]),
                now === null ? null : dayTime(new Date(miss.at), now, zone, language),
              ]}
            />
          ))}
        </List>
        {all || misses.length <= FIRST ? null : (
          <Button onClick={() => setAll(true)}>{t("analytics.viewMore")}</Button>
        )}
      </Awaited>
    </DrawerPart>
  );
}

/** What the list knows about an item that is there already: what gives it, and who came when none was left. */
function Known({
  language,
  api,
  pages,
  item,
}: Readonly<{ language: Language; api: string; pages: string; item: QuestItem }>) {
  return (
    <>
      <GivenBy language={language} item={item} pages={pages} />
      {item.missed === 0 ? null : <Missed language={language} api={api} item={item} />}
    </>
  );
}

/** The form of an item as it is typed, what is wrong with it in words, and which field a refusal of the server is about. */
function useItemForm(
  language: Language,
  { item, asksDesk }: Readonly<{ item: QuestItem | null; asksDesk: boolean }>,
) {
  const t = useTranslator(language);
  const unitsOut = item?.unitsOut ?? 0;
  const form = useTyped<ItemTyped, ItemField>(
    () => itemTyped(item),
    (typed) => itemProblems(typed, { unitsOut, asksDesk }),
  );
  const between = (min: number) =>
    t("office.between", {
      min: formatNumber(min, language),
      max: formatNumber(ITEM_STOCK_MOST, language),
    });
  const words: Readonly<Record<ItemField, string>> = {
    name: t("rewards.invalid.name"),
    stock: between(unitsOut),
    desk: t("office.deskPlaceMissing"),
  };
  const refused = (body: unknown): null | undefined => {
    const out = refusedStock(body);
    const field = out === null ? refusedPrize(body) : "stock";
    if (field === null || field === "ranks") {
      return undefined;
    }
    form.refuse(field, out === null ? describeProblem(body, language, t).text : between(out));
    return null;
  };
  return {
    ...form,
    refused,
    problem: (field: ItemField): string | undefined =>
      form.refusal(field) ??
      (form.shows(field, isEmptyThing(form.typed, field)) ? words[field] : undefined),
  };
}

/**
 * A thing quests give at the prize desk (FR-522): its words and how many there are, never fewer than are out already.
 * Which quest gives it is chosen at the quest; the first one asks for the prize desk's place in the same form.
 */
export function ItemDrawer({
  language,
  api,
  pages,
  item,
  desk,
  menu,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  /** The address of the event's pages. */
  pages: string;
  /** Null for a new one. */
  item: QuestItem | null;
  /** For a new one: what the form has to know about the prize desk. */
  desk?: Desk;
  menu: MenuItems;
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const asksDesk = desk?.set === false;
  const form = useItemForm(language, { item, asksDesk });
  const { typed, set, problem, leave } = form;
  const { busy, taken, save } = useSteps(language, api, done, form.refused);
  const steps = async (send: SendStep): Promise<string | null> => {
    if (!(await sendDeskPlace(send, asksDesk, typed))) {
      return null;
    }
    const payload = itemBody(typed);
    const answer = await send(
      item === null
        ? { method: "POST", path: "/quest-items", payload }
        : { method: "PATCH", path: `/quest-items/${item.id}`, payload },
    );
    return answer === null ? null : t(item === null ? "office.itemAdded" : "studio.toast.saved");
  };
  const send = async (sheet: HTMLFormElement) => {
    form.send();
    if (!form.right || !(await save(steps))) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={item === null ? t("office.newItem") : named(item.name, language)}
      menu={menu}
      {...(desk === undefined ? {} : { needs: desk.needs })}
      action={t(item === null ? "questItems.add" : "studio.save.save")}
      busy={busy}
      unsaved={form.dirty && !taken}
      close={close}
      send={(sheet) => void send(sheet)}
    >
      <ThingTexts
        language={language}
        typed={typed}
        error={problem("name")}
        busy={busy}
        leave={leave("name")}
        set={set}
      />
      <Field label={t("questItems.stock")} error={problem("stock")}>
        <Input
          inputMode="numeric"
          autoComplete="off"
          value={typed.stock}
          disabled={busy}
          onBlur={leave("stock")}
          onChange={({ target }) => set({ stock: target.value })}
        />
      </Field>
      <DeskPlace
        language={language}
        asked={asksDesk}
        typed={typed}
        error={problem("desk")}
        busy={busy}
        leave={leave("desk")}
        set={set}
      />
      {item === null ? null : <Known language={language} api={api} pages={pages} item={item} />}
    </FormDrawer>
  );
}
