import { AVATARS, MESSAGES, checkUsername, type Avatar } from "@questify/shared";
import { describe, expect, it, vi } from "vitest";
import type { SignInEvent } from "#src/auth/sign-in-flow.ts";
import { NAME_WORDS, createNamed, suggestName } from "#src/auth/suggest-name.ts";

const LANGUAGES = ["en", "ar"] as const;
const everyAvatar = LANGUAGES.flatMap((language) =>
  AVATARS.map((avatar): [string, Avatar, "en" | "ar"] => [
    `${avatar} (${language})`,
    avatar,
    language,
  ]),
);
const TAKEN: SignInEvent = {
  type: "refused",
  problem: { ar: "مأخوذ", en: "Taken" },
  nameTaken: true,
};
const DONE: SignInEvent = { type: "signed_in" };

/** The lowest number every time, so a test knows the name. */
const random = () => 0;

describe("a suggested name", () => {
  it.each(everyAvatar)(
    "is one the server takes for %s, at both ends of the draw",
    (_, avatar, language) => {
      const word = MESSAGES[NAME_WORDS[avatar]][language];
      for (const draw of [0, 0.999_999]) {
        for (const taken of [0, 1, 4, 9]) {
          const name = suggestName(word, { taken, random: () => draw });
          expect(checkUsername(name), name).toEqual({ ok: true, username: name });
        }
      }
    },
  );

  it("is a word and four digits, and grows by a digit for each one that was taken", () => {
    expect(suggestName("Falcon", { random })).toBe("Falcon_1000");
    expect(suggestName("صقر", { random: () => 0.9999 })).toMatch(/^صقر_9\d{3}$/u);
    expect(suggestName("Fox", { taken: 1, random })).toBe("Fox_10000");
    expect(suggestName("Fox", { taken: 50, random })).toBe("Fox_10000000");
  });

  it("joins the words of a longer name, and leaves its place to the avatar's when it cannot stand in one", () => {
    expect(suggestName(" Explorer hat ", { random })).toBe("Explorer_hat_1000");
    expect(suggestName("a".repeat(30), { fallback: "Owl", random })).toBe("Owl_1000");
    expect(suggestName("Sara سارة", { fallback: "Owl", random })).toBe("Owl_1000");
  });
});

describe("creating the account under a name", () => {
  const word = "Falcon";

  it("sends the name and hands the answer on", async () => {
    const create = vi.fn(async () => DONE);
    expect(await createNamed({ name: "Falcon_4821", own: false, word, create, random })).toEqual({
      event: DONE,
      name: "Falcon_4821",
    });
    expect(create.mock.calls).toEqual([["Falcon_4821"]]);
  });

  it("tries the next suggestion by itself when one is taken", async () => {
    const answers = [TAKEN, TAKEN, DONE];
    const create = vi.fn(async (_name: string) => answers.shift() ?? DONE);
    const made = await createNamed({ name: "Falcon_4821", own: false, word, create, random });
    expect(made).toEqual({ event: DONE, name: "Falcon_100000" });
    expect(create.mock.calls.flat()).toEqual(["Falcon_4821", "Falcon_10000", "Falcon_100000"]);
  });

  it("stops after three of them and says so, with a new name in the field", async () => {
    const create = vi.fn(async (_name: string) => TAKEN);
    const made = await createNamed({ name: "Falcon_4821", own: false, word, create, random });
    expect(create).toHaveBeenCalledTimes(4);
    expect(made).toEqual({ event: TAKEN, name: "Falcon_10000000" });
  });

  it("never replaces a name the person wrote without telling them, and offers it with a number", async () => {
    const create = vi.fn(async (_name: string) => TAKEN);
    const made = await createNamed({ name: "Sara", own: true, word, create, random });
    expect(create).toHaveBeenCalledTimes(1);
    expect(made).toEqual({ event: TAKEN, name: "Sara_1000" });
  });

  it("changes nothing after any other refusal", async () => {
    const refused: SignInEvent = { type: "refused", problem: null };
    const create = vi.fn(async () => refused);
    expect(await createNamed({ name: "Falcon_4821", own: false, word, create, random })).toEqual({
      event: refused,
      name: "Falcon_4821",
    });
    expect(create).toHaveBeenCalledTimes(1);
  });
});
