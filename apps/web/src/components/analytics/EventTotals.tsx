"use client";

import {
  formatNumber,
  type Economy,
  type Language,
  type MessageKey,
  type Participation,
} from "@questify/shared";
import { Awaited, allOf } from "#src/components/organizer/Awaited.tsx";
import { eventPages, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { NumberStrip } from "#src/components/run/NumberStrip.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { collectedInAll } from "#src/lib/collected.ts";
import { queuesOf, type Queue, type QueueKey } from "#src/lib/prize-queues.ts";
import type { Results } from "#src/lib/prizes.ts";
import type { QuestItem } from "#src/lib/quest-items.ts";
import type { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import type { IconName } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

/** What waits, and the page that shows who for. */
const QUEUES: Readonly<
  Record<QueueKey, Readonly<{ title: MessageKey; path: string; icon: IconName }>>
> = {
  shop: { title: "rewards.title", path: "/rewards", icon: "gift" },
  ranks: { title: "prizes.title", path: "/prizes?edit=desk", icon: "trophy" },
  items: { title: "questItems.title", path: "/prizes", icon: "award" },
};

/** The address of the drawer: `?edit=waiting`. */
const WAITING = "waiting";

/** Prizes that wait in more than one place, each with the page it is handed over from. */
function WaitingDrawer({
  language,
  pages,
  queues,
  close,
}: Readonly<{
  language: Language;
  pages: string;
  queues: readonly Queue[];
  close: () => void;
}>) {
  const t = useTranslator(language);
  const title = t("office.waiting");
  return (
    <Drawer language={language} title={title} close={close}>
      <List label={title}>
        {queues.map(({ key, count }) => (
          <ListRow
            key={key}
            language={language}
            icon={QUEUES[key].icon}
            title={t(QUEUES[key].title)}
            href={`${pages}${QUEUES[key].path}`}
            figure={formatNumber(count, language)}
          />
        ))}
      </List>
    </Drawer>
  );
}

function Totals({
  info,
  participation: { joined, active, activation },
  economy,
  results,
  items,
}: Readonly<{
  info: EventInfo;
  participation: Participation;
  economy: Economy;
  results: Results;
  items: readonly QuestItem[];
}>) {
  const { language } = info;
  const t = useTranslator(language);
  const { editing, editHref, close } = useDrawerAddress();
  const number = (value: number) => formatNumber(value, language);
  const pages = eventPages(info);
  const queues = queuesOf(economy, results);
  const [queue, ...others] = queues;
  const queueHref =
    queue === undefined
      ? {}
      : { href: others.length > 0 ? editHref(WAITING) : `${pages}${QUEUES[queue.key].path}` };
  return (
    <>
      <NumberStrip
        label={t("office.totals")}
        numbers={[
          { label: t("studio.joined"), value: number(joined), href: `${pages}/players` },
          {
            label: t("office.tookPart"),
            value: number(active),
            part: activation === null ? undefined : `${number(activation)}%`,
            info: infoTip(t, "analytics.activeHint"),
          },
          {
            label: t("office.prizesCollected"),
            value: number(collectedInAll({ economy, results, items })),
          },
          {
            label: t("office.waiting"),
            value: number(economy.unclaimed),
            waits: economy.unclaimed > 0,
            ...queueHref,
          },
        ]}
      />
      {editing === WAITING && others.length > 0 ? (
        <WaitingDrawer language={language} pages={pages} queues={queues} close={close} />
      ) : null}
    </>
  );
}

type Read<Value> = ReturnType<typeof useConsoleRead<Value>>;

/** The event in four numbers, first on the page: everything under them says how they came about. */
export function EventTotals({
  info,
  participation,
  economy,
  results,
  items,
}: Readonly<{
  info: EventInfo;
  participation: Read<Participation>;
  economy: Read<Economy>;
  results: Read<Results>;
  items: Read<readonly QuestItem[]>;
}>) {
  const { language } = info;
  const t = useTranslator(language);
  return (
    <PagePart title={t("office.totals")}>
      <Awaited
        language={language}
        read={allOf(participation, economy, results, items)}
        shape="figures"
      >
        {participation.state.kind === "ready" &&
        economy.state.kind === "ready" &&
        results.state.kind === "ready" &&
        items.state.kind === "ready" ? (
          <Totals
            info={info}
            participation={participation.state.value}
            economy={economy.state.value}
            results={results.state.value}
            items={items.state.value}
          />
        ) : null}
      </Awaited>
    </PagePart>
  );
}
