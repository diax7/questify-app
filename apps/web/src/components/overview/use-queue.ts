"use client";

import { inboxSchema } from "@questify/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { startBeat } from "#src/lib/beat.ts";
import { queueReads } from "#src/lib/overview.ts";
import { FROM_A_TIMER, afterChanges, requestJson } from "#src/lib/post-json.ts";
import { queueFrom, type QueueLine } from "#src/lib/queue.ts";

export type Queue =
  | Readonly<{ kind: "loading" }>
  | Readonly<{ kind: "failed" }>
  | Readonly<{
      kind: "ready";
      lines: readonly QueueLine[];
      /** The Inbox's own number: the rows without room count too. */
      count: number;
    }>;

/** At most once a minute, beside the read after each answer. */
const EVERY_MS = 60_000;

type Ready = Extract<Queue, { kind: "ready" }>;

/** Reads what waits: first how much of each kind, then only the lists that have something, and only until it is full. */
async function readQueue(api: string, rows: number): Promise<Ready | undefined> {
  const ask = (path: string) => requestJson("GET", `${api}${path}`, undefined, FROM_A_TIMER);
  const { data: inbox } = inboxSchema.safeParse((await ask("/inbox")).body);
  if (inbox === undefined) {
    return undefined;
  }
  const answers = await Promise.all(
    queueReads(inbox, rows).map(async (read) => ({ read, ...(await ask(read.path)) })),
  );
  const queue = queueFrom(inbox, answers, rows);
  return queue === undefined ? undefined : { kind: "ready", ...queue };
}

/** What was read last stays when a newer read brings nothing; only one that never came says so. */
const afterRead = (before: Queue, read: Ready | undefined): Queue =>
  read ?? (before.kind === "ready" ? before : { kind: "failed" });

/** The queue without one of its rows. Who asks to join was never part of the Inbox's number. */
function without(queue: Queue, id: string): Queue {
  if (queue.kind !== "ready") {
    return queue;
  }
  const counted = queue.lines.some((line) => line.id === id && line.kind !== "join");
  return {
    ...queue,
    lines: queue.lines.filter((line) => line.id !== id),
    count: Math.max(0, queue.count - (counted ? 1 : 0)),
  };
}

/**
 * The first rows of the event's Inbox (FR-1825), read once a minute and right after anything in the event was changed here.
 * `rows` is how many there is room for. None of these reads is the person's own doing (CP12).
 */
export function useQueue(api: string, rows: number) {
  const [queue, setQueue] = useState<Queue>({ kind: "loading" });
  const round = useRef(0);
  const read = useCallback(async (): Promise<void> => {
    round.current += 1;
    const mine = round.current;
    const answer = await readQueue(api, rows);
    // An answer that a later read, or an answered row, has overtaken would put the row back.
    if (mine === round.current) {
      setQueue((before) => afterRead(before, answer));
    }
  }, [api, rows]);
  useEffect(() => {
    void read();
    const stopHearing = afterChanges(`${api}/`, () => void read());
    const stopBeat = startBeat(() => void read(), EVERY_MS);
    return () => {
      round.current += 1;
      stopHearing();
      stopBeat();
    };
  }, [api, read]);
  return {
    queue,
    again: () => {
      setQueue({ kind: "loading" });
      void read();
    },
    /** Takes a row off at once: the server has confirmed that it is dealt with. */
    drop: (id: string) => {
      round.current += 1;
      setQueue((before) => without(before, id));
    },
  };
}

export type QueueReads = ReturnType<typeof useQueue>;
