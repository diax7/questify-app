import type { MessageKey } from "@questify/shared";
import { randomUuid } from "#src/api/uuid.ts";
import type { PayingQuest } from "#src/event/award.ts";
import { draftOf, type PhotoDraft, type UploadAnswer } from "#src/event/photos.ts";
import { createSender } from "#src/event/sending.ts";
import { photoUnusable, type SendAnswer } from "#src/event/submissions.ts";

type Sent = Extract<SendAnswer, { kind: "sent" }>;
type NotSent = Exclude<SendAnswer, Sent>;

/** What a player answers a quest with, until the server has it. */
export type OpenAnswer = Readonly<{
  text: string;
  draft: PhotoDraft | null;
  /** The photo may be shown at the event. */
  onScreen: boolean;
  /** Why the last photo could not be taken or chosen. */
  note: MessageKey | null;
  /** What is on its way now. */
  sends: "photo" | "answer" | null;
  /** Why the last try was not taken. */
  refused: NotSent | null;
}>;

/** A quest that is answered. */
export type Asked = Readonly<{
  eventId: string;
  quest: PayingQuest;
  /** The event has a photo wall, so what the player said about their photo counts. */
  wall: boolean;
}>;

/** An answer that was not taken while nobody looked at its quest. */
export type Unsent = Asked & Readonly<{ refused: NotSent }>;

/** One answer as it goes to the server. */
export type Content = Readonly<{
  questId: string;
  text: string;
  photoId: string | null;
  onScreen: boolean;
}>;

type Deps = Readonly<{
  upload: (questId: string, draft: PhotoDraft) => Promise<UploadAnswer>;
  send: (content: Content, key: string) => Promise<SendAnswer>;
  /** An answer was taken after its player had left the quest. */
  alone: (asked: Asked, answer: Sent) => void;
}>;

const EMPTY: OpenAnswer = {
  text: "",
  draft: null,
  onScreen: false,
  note: null,
  sends: null,
  refused: null,
};
const WITHOUT_PHOTO = { kind: "uploaded", photoId: null } as const;

/** The answers of this phone, for every screen at once: what was written, what is on its way, and what did not get through. */
function createDesk() {
  const answers = new Map<string, OpenAnswer>();
  let unsent: readonly Unsent[] = [];
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of listeners) listener();
  };
  const of = (questId: string): OpenAnswer => answers.get(questId) ?? EMPTY;
  return {
    of,
    unsent: () => unsent,
    change: (questId: string, part: Partial<OpenAnswer>) => {
      answers.set(questId, { ...of(questId), ...part });
      tell();
    },
    forget: (questId: string) => {
      answers.delete(questId);
      tell();
    },
    /** Puts an answer on the list of those that did not get through, or takes it off once somebody knows. */
    list: (questId: string, news: Unsent | null) => {
      const others = unsent.filter(({ quest }) => quest.id !== questId);
      if (news === null && others.length === unsent.length) return;
      unsent = news === null ? others : [...others, news];
      tell();
    },
    clear: () => {
      answers.clear();
      unsent = [];
      tell();
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * The texts and photos players answer quests with (ADR-881). A photo takes its time in a full hall, so nobody has to wait
 * on its page: the answer goes on its way without it, what did not get through stays as it was written, and its player
 * hears of it wherever they are.
 */
export function createAnswers({ upload, send, alone }: Deps) {
  const desk = createDesk();
  /** One for each quest, so what is sent once more keeps its key, also from a page that was opened again. */
  const senders = new Map<string, ReturnType<typeof createSender>>();
  const watchers = new Map<string, (end: SendAnswer) => void>();
  /** Taken, and their page still stands: it goes on showing what was sent until the seal has its place. */
  const taken = new Set<string>();
  /** Counts the players of this phone: what one of them wrote is never sent by the next. */
  let player = 0;

  const forget = (questId: string) => {
    taken.delete(questId);
    senders.delete(questId);
    desk.forget(questId);
  };
  const senderOf = (questId: string) => {
    const sender = senders.get(questId) ?? createSender(randomUuid, () => undefined);
    senders.set(questId, sender);
    return sender;
  };
  /** The photo goes first, then the answer with its id. Null when its player signed out in between. */
  const deliver = async ({ quest, wall }: Asked): Promise<SendAnswer | null> => {
    const { id } = quest;
    const writer = player;
    const { draft, text, onScreen } = desk.of(id);
    const photo = draft === null ? WITHOUT_PHOTO : await upload(id, draft);
    if (writer !== player) return null;
    if (photo.kind !== "uploaded") return photo;
    const { photoId } = photo;
    if (draft !== null) desk.change(id, { draft: { ...draft, photoId }, sends: "answer" });
    const shown = wall && onScreen && photoId !== null;
    const answer = await senderOf(id)(JSON.stringify([text, photoId, shown]), (key) =>
      send({ questId: id, text, photoId, onScreen: shown }, key),
    );
    return writer === player ? answer : null;
  };
  const settle = (asked: Asked, answer: SendAnswer) => {
    const { id } = asked.quest;
    const watcher = watchers.get(id);
    if (answer.kind !== "sent") {
      desk.change(id, { sends: null, refused: answer });
      if (watcher === undefined) desk.list(id, { ...asked, refused: answer });
    } else if (watcher === undefined) {
      forget(id);
      alone(asked, answer);
    } else taken.add(id);
    watcher?.(answer);
  };

  return {
    of: desk.of,
    change: desk.change,
    /** Sends what stands there now, one try at a time. */
    submit: async (asked: Asked): Promise<void> => {
      const { id } = asked.quest;
      const { draft, sends } = desk.of(id);
      if (sends !== null) return;
      const photoFirst = draft !== null && draft.photoId === null;
      desk.change(id, { sends: photoFirst ? "photo" : "answer", refused: null });
      let answer = await deliver(asked);
      // The server let go of a photo that had waited too long for its answer: it goes up once more.
      if (answer !== null && photoUnusable(answer) && draft !== null) {
        desk.change(id, { draft: draftOf(draft.photo), sends: "photo" });
        answer = await deliver(asked);
      }
      if (answer !== null) settle(asked, answer);
    },
    /** Tells how an answer ended while the page of its quest stands open; the answer stops it. */
    watch: (questId: string, tell: (end: SendAnswer) => void): (() => void) => {
      watchers.set(questId, tell);
      desk.list(questId, null);
      return () => {
        if (watchers.get(questId) !== tell) return;
        watchers.delete(questId);
        if (taken.has(questId)) forget(questId);
      };
    },
    /** The answers that did not get through while nobody looked. */
    unsent: desk.unsent,
    /** Takes one off that list, because its player reads of it now. */
    told: ({ quest }: Unsent) => desk.list(quest.id, null),
    subscribe: desk.subscribe,
    /** At sign-out: what is left belongs to the person who wrote it, and nobody else may send it. */
    empty: () => {
      player += 1;
      senders.clear();
      taken.clear();
      desk.clear();
    },
  };
}
