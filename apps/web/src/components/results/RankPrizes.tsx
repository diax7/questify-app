"use client";

import { formatNumber, type Language } from "@questify/shared";
import { OnOff } from "#src/components/event/FeatureRows.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useFlip } from "#src/components/organizer/use-flip.ts";
import { useRankName } from "#src/components/results/use-rank-name.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { prizeArt } from "#src/lib/podium.ts";
import { named, type Prize, type PrizeSettings, type Results } from "#src/lib/prizes.ts";
import { piecesOf } from "#src/lib/result-steps.ts";
import { Muted } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** Whether the ranking gives prizes at all: a switch until the event starts, then how it stands and why it stays so. */
function Given({
  language,
  api,
  on: given,
  locked,
}: Readonly<{ language: Language; api: string; on: boolean; locked: boolean }>) {
  const t = useTranslator(language);
  const { on, busy, flip } = useFlip(language, api, {
    path: "/rank-prizes",
    on: given,
    payload: (rankPrizes) => ({ rankPrizes }),
  });
  return (
    <>
      <OnOff
        language={language}
        label={t("prizes.title")}
        owner={!locked}
        on={on}
        busy={busy}
        flip={(next) => void flip(next)}
      />
      {locked ? infoTip(t, "prizes.locked") : null}
    </>
  );
}

/** A prize with its places and how many pieces it takes; from the reveal on, what became of them. */
function PrizeRow({
  language,
  prize,
  results,
  href,
  menu,
}: Readonly<{
  language: Language;
  prize: Prize;
  results: Results | undefined;
  href: string | undefined;
  menu: MenuItems;
}>) {
  const t = useTranslator(language);
  const rankName = useRankName(language);
  const { needed, out } = piecesOf(prize, results);
  const count = (pieces: number) => ({ count: formatNumber(pieces, language) });
  return (
    <ListRow
      language={language}
      art={prizeArt(prize)}
      title={named(prize.name, language)}
      href={href}
      facts={[
        rankName(prize),
        prize.kind === "item" ? null : t(`office.kind.${prize.kind}`),
        out === null ? null : t("office.waitingCount", count(out.waiting)),
        out === null ? null : t("office.collectedCount", count(out.given)),
      ]}
      figure={t("office.needed", count(needed))}
      menu={menu}
    />
  );
}

/** The prizes of the ranking (FR-519), from the first place down. They come and go only until the event starts. */
export function RankPrizes({
  language,
  api,
  settings: { rankPrizes, prizes },
  results,
  locked,
  hrefOf,
  add,
  menuOf,
}: Readonly<{
  language: Language;
  api: string;
  settings: PrizeSettings;
  /** Who won what, once the event has started. */
  results: Results | undefined;
  /** The event has started: which places win something is settled. */
  locked: boolean;
  /** The drawer of a prize, while its words can still change. */
  hrefOf: ((prize: Prize) => string) | undefined;
  add: () => void;
  menuOf: (prize: Prize) => MenuItems;
}>) {
  const t = useTranslator(language);
  const none = locked ? (
    <Muted>{t("studio.empty.rankPrizes")}</Muted>
  ) : (
    <StateView
      size="section"
      art="trophy"
      title={t("studio.empty.rankPrizes")}
      action={<FirstAction onClick={add}>{t("studio.empty.rankPrizes.action")}</FirstAction>}
    />
  );
  return (
    <PagePart
      title={t("prizes.title")}
      aside={<Given language={language} api={api} on={rankPrizes} locked={locked} />}
    >
      {prizes.length === 0 ? (
        none
      ) : (
        <List ordered label={t("prizes.title")}>
          {prizes.map((prize) => (
            <PrizeRow
              key={prize.id}
              language={language}
              prize={prize}
              results={results}
              href={hrefOf?.(prize)}
              menu={menuOf(prize)}
            />
          ))}
        </List>
      )}
    </PagePart>
  );
}
