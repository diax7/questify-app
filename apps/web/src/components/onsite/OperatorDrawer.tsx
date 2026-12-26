"use client";

import {
  formatNumber,
  type Language,
  type MessageKey,
  type OperatorActivityRow,
} from "@questify/shared";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { PermissionsForm, PermissionsRead } from "#src/components/onsite/PermissionFields.tsx";
import {
  IdleChip,
  useLastAct,
  type Now,
  type OperatorLine,
} from "#src/components/onsite/TeamRows.tsx";
import type { TeamActs } from "#src/components/onsite/use-team-acts.tsx";
import styles from "#src/components/players/players.module.css";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { permissionsText, type Station } from "#src/lib/operators.ts";
import { handleOf } from "#src/lib/players.ts";
import { textFor } from "#src/lib/quests.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { BarRows } from "#src/ui/Charts.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { BulletList, Stack } from "#src/ui/Section.tsx";

/** What they did today in numbers, and the stations they scanned at, the busiest first. */
function Today({ language, did }: Readonly<{ language: Language; did: OperatorActivityRow }>) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  const others: readonly (readonly [MessageKey, number])[] = [
    ["operatorActivity.awardsLine", did.awards],
    ["operatorActivity.handOversLine", did.handOvers],
    ["operatorActivity.handledLine", did.handled],
  ];
  const busiest = Math.max(1, ...did.stations.map(({ scans }) => scans));
  return (
    <>
      <DrawerPart title={t("studio.today")}>
        <BulletList>
          <li>
            {t("operatorActivity.scansLine", {
              hour: number(did.scansHour),
              today: number(did.scans),
            })}
          </li>
          {others
            .filter(([, count]) => count > 0)
            .map(([key, count]) => (
              <li key={key}>{t(key, { count: number(count) })}</li>
            ))}
        </BulletList>
      </DrawerPart>
      {did.stations.length === 0 ? null : (
        <DrawerPart title={t("operatorActivity.stations")}>
          <BarRows
            rows={did.stations.map(({ questId, titleAr, titleEn, scans }) => ({
              key: questId,
              label: <bdi>{textFor({ ar: titleAr, en: titleEn }, language)}</bdi>,
              value: number(scans),
              share: scans / busiest,
            }))}
          />
        </DrawerPart>
      )}
    </>
  );
}

/**
 * One operator (FR-908, FR-1844): who they are, what they did today and where, and what they may do. The owner changes
 * that here and can remove them from the menu; an editor reads it.
 */
export function OperatorDrawer({
  language,
  api,
  line,
  asOf,
  live,
  stations,
  acts,
  owner,
  busy,
  close,
}: Readonly<{
  language: Language;
  api: string;
  line: OperatorLine;
  /** The moment the numbers are from; null when they could not be read. */
  asOf: Now;
  live: boolean;
  stations: readonly Station[] | null;
  acts: TeamActs;
  owner: boolean;
  busy: boolean;
  close: () => void;
}>) {
  const t = useTranslator(language);
  const lastAct = useLastAct(language);
  const { operator, through, did } = line;
  const about = { language, operator, stations };
  return (
    <Drawer
      language={language}
      title={<bdi>{handleOf(operator.username, language)}</bdi>}
      state={<IdleChip language={language} line={line} now={live ? asOf : null} />}
      menu={acts.operatorItems(operator)}
      close={close}
      busy={busy}
      about={operator.id}
    >
      <Stack>
        <div className={styles.glance}>
          <Avatar
            name={operator.avatar}
            frame={operator.frame}
            username={operator.username}
            size={72}
          />
          <Facts
            facts={[
              through,
              asOf === null ? null : lastAct(line, asOf),
              permissionsText(operator.abilities, t, language),
            ]}
          />
        </div>
        {did === null || did.lastAt === null ? null : <Today language={language} did={did} />}
        {owner ? <PermissionsForm {...about} api={api} /> : <PermissionsRead {...about} />}
      </Stack>
    </Drawer>
  );
}
