"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useState } from "react";
import { ShortMoment } from "#src/components/inbox/Ago.tsx";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { EventList } from "#src/components/organizer/EventList.tsx";
import { NoteDialog } from "#src/components/organizer/NoteDialog.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  REASON_MAX,
  firstBonusLabel,
  kindKey,
  movedBy,
  readRecord,
  removeBonusHint,
  signed,
  whoOf,
  type LedgerLine,
} from "#src/lib/awards.ts";
import { isolate } from "#src/lib/language.ts";
import { handleIn } from "#src/lib/players.ts";
import { textFor } from "#src/lib/quests.ts";
import { staffShown } from "#src/lib/support-label.ts";
import { usePages } from "#src/lib/use-pages.ts";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Player = Readonly<{ enrollmentId: string; username: string | null }>;

/** One entry: what it was for, how many points, when and by whom; a credit can be taken back from its menu. */
function RecordRow({
  language,
  line,
  remove,
}: Readonly<{ language: Language; line: LedgerLine; remove: () => void }>) {
  const t = useTranslator(language);
  const number = (value: number) => formatNumber(value, language);
  const kind = firstBonusLabel(t, line, number) ?? t(kindKey(line.kind));
  const about = textFor(line.title, language);
  const change = movedBy(line);
  const who = staffShown(whoOf(line.by), language);
  return (
    <ListRow
      language={language}
      title={about === "" ? kind : about}
      state={line.removed ? <Badge>{t("awards.removedTag")}</Badge> : undefined}
      facts={[
        change === 0 ? null : (
          <span key="points" dir="ltr">
            {signed(change, number)}
          </span>
        ),
        about === "" ? null : kind,
        line.reason,
        who === null ? null : t("awards.by", { name: isolate(who) }),
        <ShortMoment key="at" iso={line.at} language={language} />,
      ]}
      menu={[
        line.removable && {
          label: t("awards.remove"),
          icon: "trash",
          danger: true,
          select: remove,
        },
      ]}
    />
  );
}

/** Takes one entry back: how many points go, from whom, and why. */
function RemoveEntry({
  language,
  api,
  player,
  line,
  close,
}: Readonly<{
  language: Language;
  api: string;
  player: Player;
  line: LedgerLine;
  close: () => void;
}>) {
  const t = useTranslator(language);
  const { say } = useToast();
  const { busy, decide } = useDecision(language, api, (says) => {
    close();
    say(says);
  });
  const number = (value: number) => formatNumber(value, language);
  const hint = removeBonusHint(t, line, number);
  return (
    <NoteDialog
      language={language}
      title={t("awards.removeTitle", {
        points: number(line.scoreDelta),
        name: handleIn(player.username, language),
      })}
      body={[t("awards.removeBody"), ...(hint === undefined ? [] : [hint])].join(" ")}
      label={t("liveOps.reason")}
      info={infoTip(t, "awards.reasonHelp")}
      missing={t("liveOps.reasonMissing")}
      max={REASON_MAX}
      action={t("liveOps.removeGo")}
      danger
      busy={busy}
      cancel={close}
      send={(reason) =>
        void decide(
          { method: "POST", path: `/entries/${line.id}/remove`, payload: { reason } },
          t("awards.removedNotice"),
        )
      }
    />
  );
}

/**
 * One player's points, newest first (FR-320, FR-1601): every entry with who and why, and Remove in the menu of a credit
 * that can be taken back. For the player's own drawer and a flagged case.
 */
export function PointsRecord({
  language,
  api,
  player,
}: Readonly<{ language: Language; api: string; player: Player }>) {
  const t = useTranslator(language);
  const list = usePages({
    path: `${api}/players/${player.enrollmentId}/entries`,
    read: readRecord,
    under: api,
  });
  const [removing, setRemoving] = useState<LedgerLine | null>(null);
  const rows = list.pages.kind === "ready" ? list.pages.rows : [];
  return (
    <>
      <EventList language={language} list={list} empty={<Muted>{t("awards.recordEmpty")}</Muted>}>
        <List label={t("awards.record")}>
          {rows.map((line) => (
            <RecordRow
              key={line.id}
              language={language}
              line={line}
              remove={() => setRemoving(line)}
            />
          ))}
        </List>
      </EventList>
      {removing === null ? null : (
        <RemoveEntry
          key={removing.id}
          language={language}
          api={api}
          player={player}
          line={removing}
          close={() => setRemoving(null)}
        />
      )}
    </>
  );
}
