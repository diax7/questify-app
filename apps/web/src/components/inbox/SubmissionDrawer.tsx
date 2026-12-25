"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useState } from "react";
import { Ago, Moment } from "#src/components/inbox/Ago.tsx";
import { personItem } from "#src/components/inbox/person.ts";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { useSettled } from "#src/components/inbox/use-settled.ts";
import { NoteDialog } from "#src/components/organizer/NoteDialog.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { handleOf } from "#src/lib/players.ts";
import { textFor } from "#src/lib/quests.ts";
import {
  REASON_MAX,
  isUnread,
  reasonIn,
  rejectionOf,
  statusKey,
  usualReasons,
  type QueueItem,
} from "#src/lib/submissions.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { RemotePhoto } from "#src/ui/RemotePhoto.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Prose } from "#src/ui/Text.tsx";

type About = Readonly<{ language: Language; item: QueueItem }>;

/** Whether where it stands goes without saying: waiting, or approved by itself, as every one in its own list is. */
const isUsual = ({ status, auto }: QueueItem): boolean =>
  status === "pending" || (auto && status === "approved");

/** What there is to know about it beside the usual. */
export function SubmissionBadges({ language, item }: About) {
  const t = useTranslator(language);
  return (
    <>
      {isUsual(item) ? null : <Badge>{t(statusKey(item.status))}</Badge>}
      {item.auto && !isUnread(item) ? <Badge>{t("submissions.auto")}</Badge> : null}
      {item.marked ? <Badge tone="warning">{t("submissions.marked")}</Badge> : null}
    </>
  );
}

/** The points it pays, with the sign on its number's own side in both languages. */
export const pointsFact = (points: number, language: Language) => (
  <span key="points" dir="ltr">
    +{formatNumber(points, language)}
  </span>
);

/**
 * What was sent: a photo with its caption (T-301b), or the text; a deleted photo or erased words say so. A photo with no
 * link that is not marked gone (the bucket could not be signed) is only unavailable for now.
 */
function Sent({ language, item }: About) {
  const t = useTranslator(language);
  if (item.kind !== "photo") {
    return <Prose dir="auto">{item.text ?? t("submissions.erased")}</Prose>;
  }
  return (
    <>
      {typeof item.photoUrl === "string" ? (
        <RemotePhoto
          photoId={item.id}
          src={item.photoUrl}
          alt={t("photo.alt")}
          expired={t("photo.expired")}
        />
      ) : (
        <Muted>{t(item.photoGone === true ? "photo.gone" : "photo.unavailable")}</Muted>
      )}
      {item.text === null ? null : <Prose dir="auto">{item.text}</Prose>}
    </>
  );
}

/** Why it was rejected or removed, and when it was decided. */
function Outcome({ language, item }: About) {
  const t = useTranslator(language);
  if (item.status === "pending") {
    return null;
  }
  const reason = reasonIn(item, t);
  return (
    <Stack>
      {item.reasonSystem ? <Muted>{t("submissions.left")}</Muted> : null}
      {!item.reasonSystem && reason !== null ? (
        <Muted dir="auto">{t("submissions.reasonShown", { reason })}</Muted>
      ) : null}
      {item.reviewedAt === null ? null : (
        <Facts facts={[<Moment key="at" iso={item.reviewedAt} language={language} />]} />
      )}
    </Stack>
  );
}

/**
 * Taking it away: what was sent does not count, or counts no more. The reason goes to whoever sent it; for a rejection the
 * usual ones are one press each, and a quest that takes no other answer says first that it is final.
 */
function TakeAway({
  language,
  item,
  busy,
  cancel,
  send,
}: About & Readonly<{ busy: boolean; cancel: () => void; send: (reason: string) => void }>) {
  const t = useTranslator(language);
  const question =
    item.status === "pending"
      ? {
          title: t("liveOps.rejectTitle"),
          body: item.resubmit === false ? t("crew.rejectFinal") : undefined,
          action: t("submissions.reject"),
          usual: usualReasons(t),
        }
      : {
          title: t("liveOps.removeTitle"),
          body: t("liveOps.removeBody", { points: formatNumber(item.points, language) }),
          action: t("liveOps.removeGo"),
        };
  return (
    <NoteDialog
      {...question}
      language={language}
      label={t("liveOps.reason")}
      info={infoTip(t, "liveOps.reasonInfo")}
      missing={t("liveOps.reasonMissing")}
      max={REASON_MAX}
      danger
      busy={busy}
      cancel={cancel}
      send={send}
    />
  );
}

/** Everything the team can answer to one submission, each with the words that say it is done. */
function useVerdict(
  language: Language,
  api: string,
  item: QueueItem,
  done: (says: string) => void,
) {
  const t = useTranslator(language);
  const { busy, decide } = useDecision(language, api, done, item.id);
  const post = (path: string, payload: object, says: string) =>
    void decide({ method: "POST", path: `/submissions/${path}`, payload }, says);
  return {
    busy,
    approve: () => post(`${item.id}/review`, { decision: "approve" }, t("liveOps.approved")),
    markRead: () => post("seen", { ids: [item.id] }, t("liveOps.markedRead")),
    takeAway: (reason: string) =>
      item.status === "pending"
        ? post(`${item.id}/review`, rejectionOf(reason, t), t("liveOps.rejected"))
        : post(`${item.id}/remove`, { reason }, t("liveOps.removed")),
  };
}

/** The decision itself, always in sight: Approve or Reject while it waits, "Mark as read" for one that approved itself. */
function Decide({
  language,
  item,
  verdict,
  reject,
}: About & Readonly<{ verdict: ReturnType<typeof useVerdict>; reject: () => void }>) {
  const t = useTranslator(language);
  const { busy, approve, markRead } = verdict;
  const ready = useSettled(item.id) && !busy;
  if (item.status === "pending") {
    return (
      <>
        <Button changes disabled={!ready} onClick={reject}>
          {t("submissions.reject")}
        </Button>
        <Button changes variant="primary" disabled={!ready} aria-busy={busy} onClick={approve}>
          {t("submissions.approve")}
        </Button>
      </>
    );
  }
  return (
    <Button changes variant="primary" disabled={!ready} aria-busy={busy} onClick={markRead}>
      {t("liveOps.markRead")}
    </Button>
  );
}

/**
 * One submission (T-301, FR-324 to FR-328): what was sent, for which quest and how many points, with the decision always
 * in sight while it waits for one; an approved one can still be removed from its menu. The list that opened it decides
 * what happens after `done`: when it turns to the next submission without closing, everything here starts over with that
 * one.
 */
export function SubmissionDrawer({
  language,
  api,
  pages,
  item,
  close,
  done,
}: About &
  Readonly<{
    /** The event's address in the API. */
    api: string;
    /** The address of the event's pages. */
    pages: string;
    close: () => void;
    /** The server has taken the decision; `says` is what to say about it. */
    done: (says: string) => void;
  }>) {
  const t = useTranslator(language);
  const [asked, setAsked] = useState<string | null>(null);
  const verdict = useVerdict(language, api, item, done);
  const ask = () => setAsked(item.id);
  return (
    <Drawer
      language={language}
      about={item.id}
      title={<bdi>{handleOf(item.username, language)}</bdi>}
      picture={
        <Avatar name={item.avatar} frame={item.frame} username={item.username ?? ""} size={44} />
      }
      state={
        <>
          <SubmissionBadges language={language} item={item} />
          {item.kind === "photo" && item.onScreen === true ? (
            <Badge>{t("liveOps.mayShow")}</Badge>
          ) : null}
        </>
      }
      menu={[
        personItem(language, pages, item),
        item.status === "approved" && {
          label: t("submissions.remove"),
          icon: "trash",
          danger: true,
          select: ask,
        },
      ]}
      close={close}
      busy={verdict.busy}
      foot={
        item.status === "pending" || isUnread(item) ? (
          <Decide language={language} item={item} verdict={verdict} reject={ask} />
        ) : undefined
      }
    >
      <Stack>
        <Facts
          facts={[
            textFor(item.questTitle, language),
            pointsFact(item.points, language),
            <Ago key="sent" iso={item.createdAt} language={language} />,
          ]}
        />
        <Sent language={language} item={item} />
        <Outcome language={language} item={item} />
      </Stack>
      {asked === item.id ? (
        <TakeAway
          language={language}
          item={item}
          busy={verdict.busy}
          cancel={() => setAsked(null)}
          send={verdict.takeAway}
        />
      ) : null}
    </Drawer>
  );
}
