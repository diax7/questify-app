"use client";

import { formatNumber, type Language } from "@questify/shared";
import { ShortMoment } from "#src/components/inbox/Ago.tsx";
import { personHref } from "#src/components/inbox/person.ts";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { signed } from "#src/lib/awards.ts";
import { shortTime } from "#src/lib/clock.ts";
import {
  gameRoundFacts,
  integrityNotes,
  locationNotes,
  methodLabel,
  type FlagDetail,
  type IntegrityLine,
  type Scan,
} from "#src/lib/flags.ts";
import { handleIn, handleOf } from "#src/lib/players.ts";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";

type About = Readonly<{ language: Language; flag: FlagDetail }>;

const momentOf = (iso: string | null, language: Language) =>
  iso === null ? null : <ShortMoment key="at" iso={iso} language={language} />;

/** A failed device check (T-812): on which kind of phone, and what the check did not like. */
function Check({ language, line }: Readonly<{ language: Language; line: IntegrityLine }>) {
  const t = useTranslator(language);
  const [first, ...rest] = integrityNotes(line, t);
  return first === undefined ? null : (
    <ListRow
      language={language}
      title={first}
      facts={[...rest, momentOf(line.checkedAt, language)]}
    />
  );
}

/** One scan: for which quest, when, by whom and how, and where the phone said it was. */
function ScanRow({ language, flag, scan }: About & Readonly<{ scan: Scan }>) {
  const t = useTranslator(language);
  const method = methodLabel(scan.method);
  return (
    <ListRow
      language={language}
      title={scan.quest}
      facts={[
        momentOf(scan.at, language),
        ...locationNotes(flag.kind, scan, language, t),
        method === null ? null : t(method),
        scan.operator === null
          ? null
          : t("liveOps.scannedBy", { name: handleIn(scan.operator, language) }),
      ]}
    />
  );
}

/** The accounts seen on one phone; each opens its player. */
function Accounts({ language, flag, pages }: About & Readonly<{ pages: string }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  return flag.phoneAccounts.map((account) => (
    <ListRow
      key={account.enrollmentId}
      language={language}
      title={handleOf(account.username, language)}
      href={personHref(pages, account.enrollmentId)}
      facts={[
        account.lastScanAt === null
          ? null
          : t("liveOps.lastScan", {
              time: shortTime(new Date(account.lastScanAt), Date.now(), zone, language),
            }),
      ]}
    />
  ));
}

const noteKey = ({ kind, integrity }: FlagDetail) => {
  if (integrity !== null) {
    return "flags.integrity.note";
  }
  return kind === "impossible_speed" ? "flags.speedNote" : null;
};

/**
 * What a case is built on (FR-335): the accounts on the phone, a failed device check, a game's rounds, or each scan. How
 * the numbers came about, where that matters, is behind the `?`.
 */
function Seen({ language, flag, pages }: About & Readonly<{ pages: string }>) {
  const t = useTranslator(language);
  const note = noteKey(flag);
  const { integrity, phoneAccounts, gameRounds, burstScans } = flag;
  if (integrity === null && phoneAccounts.length + gameRounds.length + burstScans.length === 0) {
    return null;
  }
  return (
    <DrawerPart title={t("flags.evidence")} info={note === null ? undefined : infoTip(t, note)}>
      <List label={t("flags.evidence")}>
        {integrity === null ? null : <Check language={language} line={integrity} />}
        <Accounts language={language} flag={flag} pages={pages} />
        {gameRounds.map((round, index) => (
          <ListRow
            key={`${round.at ?? ""}-${String(index)}`}
            language={language}
            title={round.quest}
            facts={[...gameRoundFacts(round, t), momentOf(round.at, language)]}
          />
        ))}
        {burstScans.map((scan, index) => (
          <ScanRow
            key={`${scan.at ?? ""}-${String(index)}`}
            language={language}
            flag={flag}
            scan={scan}
          />
        ))}
      </List>
    </DrawerPart>
  );
}

/** The prizes that wait at the desk, each with the time it is kept until. */
function Held({ language, flag }: About) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const title = t("liveOps.heldPrizes");
  return flag.waitingItems.length === 0 ? null : (
    <DrawerPart title={title}>
      <List label={title}>
        {flag.waitingItems.map((item, index) => (
          <ListRow
            key={`${item.name}-${String(index)}`}
            language={language}
            title={item.name}
            facts={[
              item.reservedUntil === null
                ? null
                : t("liveOps.until", {
                    time: shortTime(new Date(item.reservedUntil), Date.now(), zone, language),
                  }),
            ]}
          />
        ))}
      </List>
    </DrawerPart>
  );
}

/** What was already taken back since the case was opened. */
function TakenBack({ language, flag }: About) {
  const t = useTranslator(language);
  const title = t("flags.removals");
  return flag.removals.length === 0 ? null : (
    <DrawerPart title={title}>
      <List label={title}>
        {flag.removals.map((removal) => (
          <ListRow
            key={removal.entryId}
            language={language}
            title={signed(-removal.score, (value) => formatNumber(value, language))}
            facts={[removal.reason, momentOf(removal.at, language)]}
          />
        ))}
      </List>
    </DrawerPart>
  );
}

/** Everything a case shows for the person who decides it: what was seen, what the desk holds, what was taken back. */
export function FlagEvidence(about: About & Readonly<{ pages: string }>) {
  return (
    <>
      <Seen {...about} />
      <Held language={about.language} flag={about.flag} />
      <TakenBack language={about.language} flag={about.flag} />
    </>
  );
}
