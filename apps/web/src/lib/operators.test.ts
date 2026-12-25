import { MESSAGES, type OperatorActivityRow } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { translatorFor } from "#src/lib/language.ts";
import {
  ABILITIES,
  PRESETS,
  abilityKey,
  codesText,
  groupOf,
  inviteBody,
  inviteName,
  isEmail,
  isOpenCode,
  keySegment,
  madeIds,
  permissionsText,
  presetKey,
  readTeam,
  samePermissions,
  stationsOf,
  teamRows,
  withAbility,
  wordsOf,
  type InviteView,
  type OperatorView,
} from "#src/lib/operators.ts";
import type { CategoryView } from "#src/lib/quests.ts";

const invite = (fields: Partial<InviteView>): InviteView => ({
  id: "i1",
  kind: "personal",
  label: "Gate",
  email: null,
  abilities: ["scan_quests"],
  status: "open",
  claimedBy: null,
  expiresAt: "2026-12-31T21:00:00.000Z",
  ...fields,
});
const operator = (fields: Partial<OperatorView>): OperatorView => ({
  id: "o1",
  playerId: "p1",
  username: "nora",
  avatar: "fox",
  abilities: ["scan_quests"],
  canPlay: false,
  questIds: [],
  claimedVia: null,
  ...fields,
});
const quest = (id: string, verification: readonly string[]) => ({
  id,
  verification,
  title: { ar: null, en: `Quest ${id}` },
});
const did = (id: string): OperatorActivityRow => ({
  id,
  username: id,
  scansHour: 0,
  scans: 0,
  awards: 0,
  handOvers: 0,
  handled: 0,
  lastAt: null,
  lastAction: null,
  stations: [],
});

describe("operator copy keys", () => {
  it("names every ability and preset with a message in both languages", () => {
    expect(keySegment("show_rotating_qr")).toBe("showRotatingQr");
    for (const ability of ABILITIES) {
      expect(MESSAGES, ability).toHaveProperty([abilityKey(ability)]);
    }
    for (const preset of PRESETS) {
      expect(MESSAGES, preset).toHaveProperty([presetKey(preset)]);
    }
  });
});

describe("inviteBody", () => {
  const draft = { label: " Crew ", count: 5, email: " a@b.sa ", preset: "scanner" } as const;

  it("sends only what each kind uses", () => {
    expect(inviteBody({ ...draft, kind: "personal" }, "ar")).toEqual({
      kind: "personal",
      label: "Crew",
      preset: "scanner",
    });
    expect(inviteBody({ ...draft, kind: "batch" }, "ar")).toEqual({
      kind: "batch",
      label: "Crew",
      count: 5,
      preset: "scanner",
    });
    expect(inviteBody({ ...draft, kind: "email" }, "en")).toEqual({
      kind: "email",
      email: "a@b.sa",
      preset: "scanner",
      lang: "en",
    });
  });
});

describe("readTeam", () => {
  it("takes the API's answer, and nothing that is not one", () => {
    const team = { operators: [operator({})], invites: [invite({})] };
    expect(readTeam(team)).toBe(team);
    expect(readTeam({ operators: [] })).toBeUndefined();
    expect(readTeam({ operators: [{}], invites: [] })).toBeUndefined();
    expect(readTeam(null)).toBeUndefined();
  });
});

describe("the codes that were just made", () => {
  it("are the ids in the answer", () => {
    expect(madeIds({ ids: ["a", "b"] })).toEqual(["a", "b"]);
    expect(madeIds({ ids: ["a", 7] })).toEqual(["a"]);
    expect(madeIds({})).toEqual([]);
    expect(madeIds(undefined)).toEqual([]);
  });

  it("can be shown while they are open and the owner was given their address", () => {
    expect(isOpenCode(invite({ url: "https://x/en/op#t" }))).toBe(true);
    expect(isOpenCode(invite({}))).toBe(false);
    expect(isOpenCode(invite({ status: "claimed", url: "https://x/en/op#t" }))).toBe(false);
  });

  it("are copied as one address, or a batch as a line for each with its name", () => {
    const [one, two] = [
      invite({ label: "Gate 1", url: "https://x/1" }),
      invite({ label: "Gate 2", url: "https://x/2" }),
    ].filter(isOpenCode);
    expect(codesText(one === undefined ? [] : [one])).toBe("https://x/1");
    expect(codesText([one, two].filter((code) => code !== undefined))).toBe(
      "Gate 1: https://x/1\nGate 2: https://x/2",
    );
    expect(codesText([])).toBe("");
  });
});

describe("the name of a code or an invite", () => {
  it("is what the owner called it, and for an email only what the API shows of it", () => {
    expect(inviteName(invite({}))).toBe("Gate");
    const shown = { kind: "email", label: "n•••@example.com" } as const;
    expect(inviteName(invite({ ...shown, email: "n•••@example.com" }))).toBe("n•••@example.com");
    // Once it is over the address is gone; the page still says whose it was.
    expect(inviteName(invite({ ...shown, status: "expired", email: null }))).toBe(
      "n•••@example.com",
    );
  });
});

describe("teamRows", () => {
  const nora = operator({ id: "nora", claimedVia: { inviteId: "used", label: "Gate" } });
  const omar = operator({ id: "omar", username: "omar" });
  const used = invite({ id: "used", status: "claimed" });
  const old = invite({ id: "old", status: "revoked", label: "Hall" });
  const open = invite({ id: "open", label: "Stage" });
  const rows = teamRows({ operators: [nora, omar], invites: [old, used, open] }, [
    did("omar"),
    did("nora"),
  ]);

  it("puts whoever did something last on top, then what waits for somebody, then the rest", () => {
    expect(rows.map(({ id }) => id)).toEqual(["omar", "nora", "open", "old"]);
    expect(rows.map(groupOf)).toEqual(["joined", "joined", "open", "old"]);
  });

  it("tells a code in the line of the one who came through it", () => {
    const line = rows.find(({ id }) => id === "nora");
    expect(line?.kind === "operator" ? line.through : undefined).toBe("Gate");
    expect(rows.some(({ id }) => id === "used")).toBe(false);
  });

  it("keeps a code whose operator was removed", () => {
    const left = teamRows({ operators: [], invites: [used] }, []);
    expect(left.map(groupOf)).toEqual(["old"]);
  });

  it("stands without the activity, and with people it does not know", () => {
    const plain = teamRows({ operators: [nora, omar], invites: [] }, []);
    expect(plain.map(({ id }) => id)).toEqual(["nora", "omar"]);
    const [first] = plain;
    expect(first?.kind === "operator" ? [first.through, first.did] : null).toEqual([null, null]);
  });

  it("finds a person by name or code, and a code by its name", () => {
    expect(rows.map(wordsOf)).toEqual([["omar", null], ["nora", "Gate"], ["Stage"], ["Hall"]]);
  });
});

describe("what an operator may do", () => {
  const t = translatorFor("en");

  it("is named when it is everything or one thing, and counted otherwise", () => {
    expect(permissionsText(ABILITIES, t, "en")).toBe("All permissions");
    expect(permissionsText(["scan_quests"], t, "en")).toBe("Scan codes");
    expect(permissionsText(["review", "help_desk"], t, "en")).toBe("Permissions: 2");
    expect(permissionsText(["something_new"], t, "en")).toBe("Permissions: 0");
  });

  it("is the same in whatever order it was chosen", () => {
    const one = { abilities: ["award", "review"], canPlay: true, questIds: ["a", "b"] };
    expect(samePermissions(one, { ...one, questIds: ["b", "a"] })).toBe(true);
    expect(samePermissions(one, { ...one, questIds: ["a"] })).toBe(false);
    expect(samePermissions(one, { ...one, abilities: ["award", "scan_quests"] })).toBe(false);
    expect(samePermissions(one, { ...one, canPlay: false })).toBe(false);
  });

  it("can be limited to the quests that are done by an operator's scan", () => {
    const categories = [
      { quests: [quest("a", ["my_qr"]), quest("b", ["quest_qr"])] },
      { quests: [quest("c", ["quest_qr", "my_qr"])] },
    ] as unknown as readonly CategoryView[];
    expect(stationsOf(categories, "en")).toEqual([
      { id: "a", title: "Quest a" },
      { id: "c", title: "Quest c" },
    ]);
  });
});

describe("isEmail", () => {
  it("takes what can be an address", () => {
    expect(isEmail(" nora@example.com ")).toBe(true);
    expect(isEmail("nora@example")).toBe(false);
    expect(isEmail("nora example@example.com")).toBe(false);
    expect(isEmail("@example.com")).toBe(false);
    expect(isEmail(`${"n".repeat(250)}@example.com`)).toBe(false);
    expect(isEmail("")).toBe(false);
  });
});

describe("withAbility", () => {
  it("turns one ability on or off and keeps the API's order", () => {
    expect(withAbility(["review", "scan_quests"], "award", true)).toEqual([
      "scan_quests",
      "award",
      "review",
    ]);
    expect(withAbility(["scan_quests", "award"], "scan_quests", false)).toEqual(["award"]);
  });
});
