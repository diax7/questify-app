import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Image } from "react-native";
import { api } from "#src/api/app-session.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { feel, type Feeling } from "#src/operator/feel.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { usualReason } from "#src/operator/reject-reasons.ts";
import { DOUBLE_TAP_MS } from "#src/operator/station-flow.ts";
import {
  fetchReviewQueue,
  sendReview,
  tableOf,
  type ReviewAnswer,
  type ReviewItem,
  type ReviewQueue,
} from "#src/operator/review.ts";
import { pageOf, useTool } from "#src/operator/Tool.tsx";
import { useTell, type Say } from "#src/operator/use-answer.tsx";
import { useHere } from "#src/operator/use-every.ts";

export type Decision = "approve" | "reject";

/** What became of the answer on the page. `words` are the server's, when someone else was faster. */
export type Verdict = Readonly<{ what: Decision | "gone"; words?: string | undefined }>;

/** How long an answer wears what became of it before the next one comes; someone else's words take longer to read. */
const WORN_MS = { approve: 700, reject: 700, gone: 1_800 } as const satisfies Record<
  Verdict["what"],
  number
>;

/** A yes rings; a no is only felt, so nobody beside the operator hears it. */
const FELT = { approve: "green", reject: "read" } as const satisfies Record<Decision, Feeling>;

/** A photo's link lives five minutes: a queue that is older gets new ones. */
const LINKS_MS = 4 * 60_000;
/** More are asked for while there are still some to look at. */
const FEW = 10;

/** The next photo is there before the thumb asks for it. */
function usePhotoAhead(next: ReviewItem | null) {
  const url = next?.photoUrl ?? null;
  useEffect(() => {
    if (url !== null) void Promise.resolve(Image.prefetch(url)).catch(() => undefined);
  }, [url]);
}

/** The queue as it was last read, the answer the Inbox opened first. */
function useQueue() {
  const { first } = useLocalSearchParams<{ first?: string }>();
  const readAt = useRef(0);
  const read = useTool<ReviewQueue>(async (eventId) => {
    const answer = await fetchReviewQueue(api.session, eventId, first);
    if (answer.kind !== "queue") return answer;
    readAt.current = Date.now();
    return { kind: "page", page: answer };
  });
  const queue = pageOf(read);
  const more = queue?.more === true;
  /** Reads again before the links run out, and while there are still some to look at. */
  const keepUp = (waiting: number) => {
    const old = Date.now() - readAt.current > LINKS_MS;
    if (old || (more && waiting <= FEW)) read.retry();
  };
  return { read, items: queue?.items ?? [], more, keepUp };
}

/** Runs one thing a little later, unless the page has gone by then. */
function useSoon() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (ms: number, run: () => void) => {
    timer.current = setTimeout(run, ms);
  };
}

/**
 * The review queue at work (FR-324, FR-325): one answer after another, the next one already there, each decision sent
 * under one key until the server has answered it. What became of an answer is said on that very answer; then the answer,
 * its player and the count change in one step, and nothing on the page belongs to two of them.
 */
export function useReview(say: Say) {
  const { language } = useI18n();
  const { eventId, keys } = useOperator();
  const tell = useTell(say);
  const here = useHere();
  const { read, items, more, keepUp } = useQueue();
  const shownAt = useRef(0);
  const [handled, setHandled] = useState<ReadonlySet<string>>(new Set());
  const [held, setHeld] = useState<ReviewItem | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const soon = useSoon();
  const [busy, setBusy] = useState<Decision | null>(null);
  const { current, next, waiting } = tableOf(items, handled, held, refused);
  if (current !== held) setHeld(current);
  usePhotoAhead(next);

  /** This one is dealt with: it says so for a moment, and the next one takes its place. */
  const onward = (id: string, done: Verdict, feeling: Feeling) => {
    feel(feeling);
    setVerdict(done);
    soon(WORN_MS[done.what], () => {
      setVerdict(null);
      setHandled((now) => new Set(now).add(id));
      setHeld(null);
      shownAt.current = Date.now();
      keepUp(waiting);
    });
  };

  const settle = (id: string, decision: Decision, answer: ReviewAnswer) => {
    if (answer.kind === "done") return onward(id, { what: decision }, FELT[decision]);
    if (answer.kind === "refused") {
      // Perhaps it is no longer this operator's to decide: the queue as it is now knows.
      setRefused(id);
      read.retry();
    }
    if (answer.kind !== "gone") return tell(answer);
    onward(id, { what: "gone", words: answer.message?.[language] }, "orange");
  };

  const decide = async (decision: Decision, reason = "") => {
    // An answer that came up under the thumb this moment has not been looked at; one with a verdict is on its way out.
    const fresh = Date.now() - shownAt.current < DOUBLE_TAP_MS;
    if (current === null || busy !== null || verdict !== null || fresh) return;
    const { id, keyed } = current;
    const what = `${decision}:${id}:${reason}`;
    setBusy(decision);
    const reasonKey = keyed ? usualReason(reason) : undefined;
    const request = { eventId, submissionId: id, decision, reason, reasonKey, key: keys.of(what) };
    const answer = await sendReview(api.session, request);
    keys.answered(what, answer);
    if (!here.current) return;
    setBusy(null);
    settle(id, decision, answer);
  };

  /** The newest link of the photo that is looked at, for one whose link ran out. */
  const photoUrl = items.find(({ id }) => id === current?.id)?.photoUrl ?? current?.photoUrl;
  return { read, current, photoUrl: photoUrl ?? null, waiting, more, verdict, busy, decide };
}
