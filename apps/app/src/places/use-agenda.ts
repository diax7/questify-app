import { joinList, type MemberSession } from "@questify/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { cancelRegistration, fetchAgenda, registerFor, type AgendaAct } from "#src/event/agenda.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { toHome, useAgain } from "#src/places/again.ts";
import {
  movedSince,
  noteAgenda,
  recallAgenda,
  remembered,
  useAgendaMemory,
  type Moved,
} from "#src/places/agenda-memory.ts";
import { withSeat } from "#src/places/day.ts";
import { sounds } from "#src/platform/sound.ts";
import { useRead } from "#src/questify/use-read.ts";

/** The sessions, read when the page is looked at and every half minute there. */
export function useAgenda(eventId: string) {
  const turn = useAgain();
  return useRead<readonly MemberSession[]>(async () => {
    const answer = await fetchAgenda(api.session, eventId);
    if (answer.kind === "signed_out") return toHome();
    return answer.kind === "agenda" ? answer.sessions : null;
  }, [eventId, turn]);
}

/** The sessions that have moved since this phone last showed them. Each is told during one visit to the page. */
export function useMoved(eventId: string, sessions: readonly MemberSession[] | null) {
  const memory = useAgendaMemory(eventId);
  const [moved, setMoved] = useState<Readonly<Record<string, Moved>>>({});
  useEffect(() => void recallAgenda(keyValueStore, eventId), [eventId]);
  useEffect(() => {
    if (sessions === null || memory === null) return;
    const news = movedSince(memory.seen ?? {}, sessions);
    if (Object.keys(news).length > 0) setMoved((told) => ({ ...told, ...news }));
    const seen = remembered(sessions);
    if (JSON.stringify(seen) !== JSON.stringify(memory.seen))
      void noteAgenda(keyValueStore, eventId, { seen });
  }, [eventId, sessions, memory]);
  return moved;
}

export type Named = Readonly<{ id: string }>;

/**
 * The session a notice, the map or a link names (`?session=`), once for each time it is named: `clear` takes it out of the
 * address. One that is not on the agenda any more names nothing, and the agenda is simply open.
 */
export function useNamed(
  asked: string | undefined,
  sessions: readonly MemberSession[],
  clear: () => void,
): Named | null {
  const [named, setNamed] = useState<Named | null>(null);
  const there = sessions.find(({ id }) => id === asked)?.id;
  useEffect(() => {
    if (there === undefined) return;
    setNamed({ id: there });
    clear();
  }, [there]);
  return named;
}

/** What has to be asked before a seat is taken or given back. */
export type Question = Readonly<{ id: string; kind: "cancel" }> | Overlap;
type Overlap = Readonly<{ id: string; kind: "overlap"; titles: string }>;

type Act = "register" | "anyway" | "cancel";
type Asked = Readonly<{ act: Act; id: string }>;
type Problem = Asked & Readonly<{ text: string }>;

/** The agenda says what was asked for: it had worked, and only its answer was lost. */
const hasWorked = ({ act, id }: Asked, read: readonly MemberSession[]): boolean =>
  read.find((session) => session.id === id)?.registered === (act !== "cancel");

/**
 * One key for each thing asked of the server, kept until it has answered: asking again after a lost line takes one seat.
 * Once the agenda says that it had worked the key is done as well, or the next seat would only hear the old answer.
 */
function useKeys(read: readonly MemberSession[]) {
  const kept = useRef(new Map<string, Asked & Readonly<{ key: string }>>());
  useEffect(() => {
    for (const [name, asked] of kept.current) if (hasWorked(asked, read)) kept.current.delete(name);
  }, [read]);
  return useCallback(async (act: Act, id: string, ask: (key: string) => Promise<AgendaAct>) => {
    const name = `${act} ${id}`;
    const key = kept.current.get(name)?.key ?? randomUuid();
    kept.current.set(name, { act, id, key });
    const answer = await ask(key);
    if (answer.kind !== "network") kept.current.delete(name);
    return answer;
  }, []);
}

/** What the server has just said of one seat, until the next read of the agenda says it as well. */
type News = Readonly<{ id: string; held: boolean; of: readonly MemberSession[] }>;

/** What a refusal or a lost line says, or nothing when it worked. */
function useWhy() {
  const { t, language } = useI18n();
  return (answer: AgendaAct): string | null => {
    if (answer.kind === "network") return t("agenda.actionFailed");
    if (answer.kind !== "refused") return null;
    return answer.message?.[language] ?? t("agenda.actionFailed");
  };
}

/** Taking a seat and giving it back. */
export function useSeat(eventId: string, read: readonly MemberSession[], reload: () => void) {
  const { language } = useI18n();
  const once = useKeys(read);
  const why = useWhy();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [news, setNews] = useState<News | null>(null);

  const heard = (kind: Act, id: string, answer: AgendaAct): void => {
    if (answer.kind === "signed_out") return void toHome();
    if (answer.kind === "overlap") {
      const titles = answer.titles.map((title) => title[language]);
      return setQuestion({ id, kind: "overlap", titles: joinList(titles, language) });
    }
    const text = why(answer);
    if (text !== null) setProblem({ act: kind, id, text });
    else {
      const held = answer.kind === "registered";
      setNews({ id, held, of: read });
      if (held) sounds.cue("turn");
    }
    // Nobody heard it: the question stays, so the same thing can be asked again.
    if (answer.kind !== "network") setQuestion(null);
    reload();
  };

  const act = async (kind: Act, id: string): Promise<void> => {
    if (busy !== null) return;
    setBusy(id);
    setProblem(null);
    const answer = await once(kind, id, (idempotencyKey) =>
      kind === "cancel"
        ? cancelRegistration(api.session, eventId, id, idempotencyKey)
        : registerFor(api.session, eventId, id, {
            confirmOverlap: kind === "anyway",
            idempotencyKey,
          }),
    );
    setBusy(null);
    heard(kind, id, answer);
  };

  return {
    busy,
    problem: problem === null || hasWorked(problem, read) ? null : problem,
    question,
    /** The agenda as it stands now. */
    sessions: useMemo(
      () => (news?.of === read ? withSeat(read, news.id, news.held) : read),
      [read, news],
    ),
    register: (id: string) => void act("register", id),
    askCancel: (id: string) => setQuestion({ id, kind: "cancel" }),
    /** Yes to the question: the seat is given back, or taken all the same. */
    yes: () => {
      if (question !== null)
        void act(question.kind === "cancel" ? "cancel" : "anyway", question.id);
    },
    no: () => setQuestion(null),
    /** The session is left: what was said about it goes. */
    leave: () => {
      setQuestion(null);
      setProblem(null);
    },
  };
}

export type Seat = ReturnType<typeof useSeat>;
