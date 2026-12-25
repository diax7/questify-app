"use client";

import { formatNumber, joinList, type Language } from "@questify/shared";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { rewardArt } from "#src/lib/art-meaning.ts";
import { named } from "#src/lib/prizes.ts";
import { linked, type QuestItem } from "#src/lib/quest-items.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";

/** What gives an item, by name: quests, and stages of the trail. */
export const givenBy = ({ quests, categories }: QuestItem, language: Language): string =>
  joinList(
    [...quests, ...categories].map(({ name }) => named(name, language)),
    language,
  );

function ItemRow({
  language,
  item,
  href,
  menu,
}: Readonly<{
  language: Language;
  item: QuestItem;
  href: string | undefined;
  menu: MenuItems;
}>) {
  const t = useTranslator(language);
  const count = (number: number) => formatNumber(number, language);
  const { name, stockLeft, stockTotal, missed } = item;
  const gives = linked(item);
  return (
    <ListRow
      language={language}
      art={rewardArt({ name, kind: "item", section: null })}
      title={named(name, language)}
      href={href}
      state={
        gives && stockLeft <= 0 ? (
          <Badge tone="danger">{t("questItems.reason.outOfStock")}</Badge>
        ) : undefined
      }
      facts={[
        t("questItems.left", { left: count(stockLeft), total: count(stockTotal) }),
        gives
          ? t("questItems.givenBy", { names: givenBy(item, language) })
          : t("questItems.notLinked"),
        missed === 0 ? null : t("questItems.missed", { count: count(missed) }),
      ]}
      menu={menu}
    />
  );
}

/** The things quests give at the prize desk (FR-522): what is left of each, what gives it, and who came too late for it. */
export function QuestItems({
  language,
  items,
  hrefOf,
  add,
  menuOf,
}: Readonly<{
  language: Language;
  items: readonly QuestItem[];
  /** The drawer of an item, while anything can still change. */
  hrefOf: ((item: QuestItem) => string) | undefined;
  /** Left out once the event is over: no quest could give a new one. */
  add: (() => void) | undefined;
  menuOf: (item: QuestItem) => MenuItems;
}>) {
  const t = useTranslator(language);
  if (items.length === 0 && add === undefined) {
    return null;
  }
  return (
    <PagePart
      title={t("questItems.title")}
      aside={
        <>
          {infoTip(t, "questItems.intro")}
          {add === undefined ? null : (
            <Button size="sm" onClick={add}>
              <Icon name="plus" />
              {t("questItems.add")}
            </Button>
          )}
        </>
      }
    >
      {items.length === 0 ? (
        <Muted>{t("questItems.empty")}</Muted>
      ) : (
        <List label={t("questItems.title")}>
          {items.map((item) => (
            <ItemRow
              key={item.id}
              language={language}
              item={item}
              href={hrefOf?.(item)}
              menu={menuOf(item)}
            />
          ))}
        </List>
      )}
    </PagePart>
  );
}
