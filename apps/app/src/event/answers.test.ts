import { describe, expect, it, vi } from "vitest";
import { createAnswers, type Asked, type Content } from "#src/event/answers.ts";
import { draftOf, type PhotoDraft, type UploadAnswer } from "#src/event/photos.ts";
import { paidExtrasOf } from "#src/event/quests-api.ts";
import type { SendAnswer } from "#src/event/submissions.ts";
import { aQuest } from "#src/testing/quests.ts";

const LOST = { kind: "network" } as const;
const taken: SendAnswer = { kind: "sent", status: "pending", points: 20, ...paidExtrasOf({}) };
const no = (code: string): SendAnswer => ({ kind: "refused", code, message: null });
const lantern = draftOf({ uri: "file:///lantern.jpg", type: "image/jpeg", file: null });

const photo: Asked = { eventId: "fair", quest: aQuest("photo"), wall: true };
const { id } = photo.quest;

/** Lets everything that has its answer go on. */
const settled = () => new Promise<void>((done) => setTimeout(done));

/** A phone whose photos and answers are on their way until a test says how each of them ends. */
function phone() {
  const uploads: { draft: PhotoDraft; ends: (answer: UploadAnswer) => void }[] = [];
  const sends: { content: Content; key: string; ends: (answer: SendAnswer) => void }[] = [];
  const alone = vi.fn();
  const answers = createAnswers({
    upload: async (_questId, draft) => {
      const { photoId } = draft;
      if (photoId !== null) return { kind: "uploaded", photoId };
      return new Promise((ends) => uploads.push({ draft, ends }));
    },
    send: (content, key) => new Promise((ends) => sends.push({ content, key, ends })),
    alone,
  });
  return {
    answers,
    uploads,
    sends,
    alone,
    now: () => answers.of(id),
    submits: async (asked = photo) => {
      void answers.submit(asked);
      await settled();
    },
    uploaded: async (answer: UploadAnswer = { kind: "uploaded", photoId: "stored" }) => {
      uploads.at(-1)?.ends(answer);
      await settled();
    },
    ends: async (answer: SendAnswer) => {
      sends.at(-1)?.ends(answer);
      await settled();
    },
  };
}

describe("an answer whose page was closed while it was on its way", () => {
  it("still stands there when its photo did not get through, and its player hears of it once", async () => {
    const { answers, now, submits, uploaded, sends } = phone();
    const close = answers.watch(id, vi.fn());
    answers.change(id, { draft: lantern, text: "By the gate" });
    await submits();
    expect(now().sends).toBe("photo");
    close();
    await uploaded(LOST);
    expect(sends).toEqual([]);
    expect(now()).toMatchObject({ text: "By the gate", draft: lantern, sends: null });
    expect(now().refused).toEqual(LOST);
    expect(answers.unsent()).toEqual([{ ...photo, refused: LOST }]);
    // Whoever opens the page reads it there.
    const open = vi.fn();
    answers.watch(id, open);
    expect(answers.unsent()).toEqual([]);
    expect(open).not.toHaveBeenCalled();
  });

  it("goes off the list as soon as its player reads of it, and stays as it was written", async () => {
    const { answers, now, submits, ends } = phone();
    answers.change(id, { text: "The first star" });
    await submits();
    await ends(no("maintenance"));
    const [unsent] = answers.unsent();
    if (unsent !== undefined) answers.told(unsent);
    expect(answers.unsent()).toEqual([]);
    expect(now().text).toBe("The first star");
  });

  it("is forgotten once it was taken, and whoever keeps the trail and the purse hears of it", async () => {
    const { answers, now, alone, submits, uploaded, ends } = phone();
    const close = answers.watch(id, vi.fn());
    answers.change(id, { draft: lantern });
    await submits();
    close();
    await uploaded();
    await ends(taken);
    expect(alone).toHaveBeenCalledExactlyOnceWith(photo, taken);
    expect(now()).toMatchObject({ text: "", draft: null, sends: null });
    expect(answers.unsent()).toEqual([]);
  });

  it("is told to the page that stands open when it ends, not to the one that was closed", async () => {
    const { answers, alone, submits, uploaded, ends } = phone();
    const [closed, open] = [vi.fn(), vi.fn()];
    const close = answers.watch(id, closed);
    answers.change(id, { draft: lantern });
    await submits();
    const openAgain = answers.watch(id, open);
    // The router draws the new page before it takes the old one away.
    close();
    await uploaded();
    await ends(taken);
    expect(open).toHaveBeenCalledExactlyOnceWith(taken);
    expect(closed).not.toHaveBeenCalled();
    expect(alone).not.toHaveBeenCalled();
    openAgain();
  });
});

describe("an answer on its page", () => {
  it("stays as it was sent until the seal has its place, and then the page is empty", async () => {
    const { answers, now, submits, ends } = phone();
    const close = answers.watch(id, vi.fn());
    answers.change(id, { text: "The first star" });
    await submits();
    await ends(taken);
    expect(now()).toMatchObject({ text: "The first star", sends: "answer" });
    close();
    expect(now()).toMatchObject({ text: "", sends: null });
  });

  it("goes out once, however often Send is pressed", async () => {
    const { answers, uploads, sends, submits, uploaded } = phone();
    answers.change(id, { draft: lantern });
    await submits();
    await submits();
    expect(uploads).toHaveLength(1);
    await uploaded();
    await submits();
    expect(sends).toHaveLength(1);
  });

  it("keeps its key after a lost connection, also on a page that was opened again, until it changes", async () => {
    const { answers, sends, submits, ends } = phone();
    const close = answers.watch(id, vi.fn());
    answers.change(id, { text: "The first star" });
    await submits();
    await ends(LOST);
    close();
    answers.watch(id, vi.fn());
    await submits();
    await ends(no("request_in_progress"));
    await submits();
    await ends(LOST);
    answers.change(id, { text: "The second star" });
    await submits();
    const keys = sends.map(({ key }) => key);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).toBe(keys[0]);
    expect(keys[3]).not.toBe(keys[0]);
  });

  it("sends a photo that is stored already without uploading it again", async () => {
    const { answers, uploads, sends, submits, uploaded, ends } = phone();
    answers.change(id, { draft: lantern });
    await submits();
    await uploaded();
    await ends(LOST);
    await submits();
    expect(uploads).toHaveLength(1);
    expect(sends.map(({ content }) => content.photoId)).toEqual(["stored", "stored"]);
    expect(sends[1]?.key).toBe(sends[0]?.key);
  });

  it("uploads a photo the server has let go of once more by itself, with a new key, and only once", async () => {
    const { answers, uploads, sends, now, submits, uploaded, ends } = phone();
    answers.watch(id, vi.fn());
    answers.change(id, { draft: lantern });
    await submits();
    await uploaded();
    await ends(no("photo_unusable"));
    expect(now().sends).toBe("photo");
    expect(uploads).toHaveLength(2);
    expect(uploads[1]?.draft).toMatchObject({ photo: lantern.photo, photoId: null });
    expect(uploads[1]?.draft.key).not.toBe(lantern.key);
    await uploaded({ kind: "uploaded", photoId: "again" });
    expect(sends[1]?.content.photoId).toBe("again");
    await ends(no("photo_unusable"));
    expect(uploads).toHaveLength(2);
    expect(now()).toMatchObject({ sends: null, refused: no("photo_unusable") });
  });

  it("says that a photo may be shown only where there is a wall, and never of a text", async () => {
    const { answers, sends, submits, uploaded, ends } = phone();
    answers.change(id, { draft: lantern, onScreen: true });
    for (const asked of [photo, { ...photo, wall: false }]) {
      await submits(asked);
      await uploaded();
      await ends(LOST);
    }
    answers.change(id, { draft: null, text: "The first star" });
    await submits();
    expect(sends.map(({ content }) => content.onScreen)).toEqual([true, false, false]);
  });
});

describe("the next person on this phone", () => {
  it("finds nothing of the last one, and sends nothing for them", async () => {
    const { answers, sends, alone, now, submits, uploaded } = phone();
    answers.change(id, { draft: lantern, text: "Mine" });
    await submits();
    answers.empty();
    expect(now()).toMatchObject({ text: "", draft: null, sends: null });
    await uploaded();
    expect(sends).toEqual([]);
    expect(now().draft).toBeNull();
    expect(alone).not.toHaveBeenCalled();
  });

  it("is not told how the last one's answer ended", async () => {
    const { answers, alone, now, submits, ends } = phone();
    answers.change(id, { text: "Mine" });
    await submits();
    answers.empty();
    await ends(LOST);
    expect(now().refused).toBeNull();
    expect(answers.unsent()).toEqual([]);
    expect(alone).not.toHaveBeenCalled();
  });
});
