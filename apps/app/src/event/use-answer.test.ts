import { createElement, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthedResult } from "#src/api/session.ts";
import type { useAnswer as UseAnswer } from "#src/event/use-answer.ts";
import { answered, refused } from "#src/testing/answers.ts";
import { aQuest } from "#src/testing/quests.ts";
import { runHook } from "#src/testing/run-hook.ts";

/** What the phone asked the server and has no answer to yet. */
const asked = vi.hoisted(() => ({
  open: [] as { path: string; ends: (answer: unknown) => void }[],
}));
vi.mock("#src/api/app-session.ts", () => ({
  api: {
    session: {
      request: ({ path }: { path: string }) =>
        new Promise((ends) => asked.open.push({ path, ends })),
    },
  },
}));
vi.mock("#src/event/EventContext.tsx", () => ({ useEvent: () => ({ eventId: "fair" }) }));
vi.mock("#src/event/PhotoField.tsx", async () => {
  const { draftOf } = await import("#src/event/photos.ts");
  const file = new Blob(["jpeg"]);
  return {
    choosePhoto: async () => ({
      draft: draftOf({ uri: "blob:lantern", type: "image/jpeg", file }),
      note: null,
    }),
    useLostPhoto: () => undefined,
  };
});

const { answers } = await import("#src/event/my-answers.ts");
const { SendingContext } = await import("#src/event/sending.ts");
const { useAnswer } = await import("#src/event/use-answer.ts");

const quest = aQuest("photo", { type: "submission" });

/** Its page, inside a sheet that hears when it has to stay. */
async function page() {
  const holds: boolean[] = [];
  const [onPaid, onRefused] = [vi.fn(), vi.fn()];
  const tell = (on: boolean) => void holds.push(on);
  const shown: { answer?: ReturnType<typeof UseAnswer> } = {};
  const Form = () => {
    shown.answer = useAnswer({ quest, onPaid, onRefused }, false);
    return null;
  };
  const { does, leaves } = await runHook(
    () => useState(false),
    ([settling]) =>
      createElement(SendingContext.Provider, { value: { tell, settling } }, createElement(Form)),
  );
  const form = () => shown.answer as ReturnType<typeof UseAnswer>;
  return { holds, onPaid, onRefused, form, does, leaves };
}

const settled = () => new Promise<void>((done) => setTimeout(done));
/** The server's word on what was asked last. */
async function says(path: string, answer: AuthedResult) {
  const last = asked.open.pop();
  expect(last?.path).toBe(path);
  last?.ends(answer);
  await settled();
}
const PHOTO = "/v1/quests/photo/photo";
const SUBMIT = "/v1/quests/photo/submit";

beforeEach(() => {
  asked.open = [];
  answers.empty();
});

describe("the page of a photo quest", () => {
  it("may be closed while the photo goes up; one that failed stands there again, with the reason", async () => {
    const first = await page();
    await first.does(() => first.form().photos.pick("library"));
    await first.does(() => first.form().setText("By the gate"));
    await first.does(() => first.form().submit());
    expect(first.form()).toMatchObject({ waits: true, photos: { uploading: true } });
    expect(first.holds).toEqual([]);
    await first.leaves();
    await says(PHOTO, { kind: "network" });
    expect(answers.unsent()).toHaveLength(1);

    const again = await page();
    expect(again.form()).toMatchObject({
      text: "By the gate",
      waits: false,
      refused: { kind: "network" },
      photos: { photo: { uri: "blob:lantern" }, uploading: false },
    });
    expect(answers.unsent()).toEqual([]);
    expect(first.onRefused).not.toHaveBeenCalled();
    await again.leaves();
  });

  it("stays while the answer itself is on its way, and says what it pays", async () => {
    const { form, holds, onPaid, does, leaves } = await page();
    await does(() => form().photos.pick("library"));
    await does(() => form().submit());
    await does(() => says(PHOTO, answered({ photoId: "stored" })));
    expect(form()).toMatchObject({ waits: true, photos: { uploading: false } });
    expect(holds).toEqual([true]);
    await does(() => says(SUBMIT, answered({ status: "pending", points: 20 })));
    expect(onPaid).toHaveBeenCalledOnce();
    expect(onPaid.mock.lastCall?.[0]).toMatchObject({ points: 20, waiting: true });
    // What was sent stands there until the seal takes the place of the page.
    expect(form()).toMatchObject({ waits: true, photos: { photo: { uri: "blob:lantern" } } });
    await leaves();
    expect(holds).toEqual([true, false]);
    expect(answers.of(quest.id).draft).toBeNull();
  });

  it("takes a refusal away as soon as something changes", async () => {
    const { form, onRefused, does, leaves } = await page();
    await does(() => form().setText("The first star"));
    await does(() => form().submit());
    await does(() => says(SUBMIT, refused(409, "paused")));
    expect(form().refused).toMatchObject({ code: "paused" });
    expect(onRefused).toHaveBeenCalledOnce();
    await does(() => form().setText("The first stars"));
    expect(form().refused).toBeNull();
    await leaves();
  });

  it("asks for the newest guidelines in the place of the answer, which it keeps", async () => {
    const { form, onRefused, does, leaves } = await page();
    await does(() => form().setText("The first star"));
    await does(() => form().submit());
    await does(() => says(SUBMIT, refused(409, "guidelines_required")));
    expect(form()).toMatchObject({ rules: true, refused: null, text: "The first star" });
    expect(onRefused).not.toHaveBeenCalled();
    // Accepted: the same answer goes out again.
    await does(() => form().submit());
    expect(form().rules).toBe(false);
    expect(asked.open).toHaveLength(1);
    await leaves();
  });
});
