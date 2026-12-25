import { describe, expect, it } from "vitest";
import type { Session } from "#src/api/session.ts";
import type { ReadCode } from "#src/event/scan-flow.ts";
import { sendCode } from "#src/event/scan-send.ts";

const ID = "5f0c2b1e-8d4a-4c3b-9e7f-0a1b2c3d4e5f";
const MEET = `questify/meet/v1/${"A".repeat(22)}`;
const HERE = { lat: 24.7, lng: 46.6, accuracyM: 8, ageS: 2 };

/** A token laid out as `apps/api/src/quests/qr.ts` signs it: format, id, version, a 16-byte tag. */
const token = (format: number): string =>
  Buffer.concat([
    Buffer.from([format]),
    Buffer.from(ID.replaceAll("-", ""), "hex"),
    Buffer.from([0, 0, 0, 1]),
    Buffer.alloc(16, 7),
  ]).toString("base64url");

type Request = Parameters<Session["request"]>[0];

/** Sends a code and gives what the server was asked. */
async function asked(
  code: ReadCode,
  {
    platform = "ios",
    position = null,
  }: Partial<Readonly<{ platform: "ios" | "web"; position: typeof HERE | null }>> = {},
) {
  const requests: Request[] = [];
  const session = {
    request: async (request: Request) => {
      requests.push(request);
      return { kind: "network" } as const;
    },
  };
  await sendCode(session, platform, code, "key-1", position);
  expect(requests).toHaveLength(1);
  return requests[0];
}

describe("sendCode", () => {
  it.each<[string, ReadCode, string]>([
    ["a quest's code to its quest", { id: ID, token: token(0x01) }, `/v1/quests/${ID}/complete`],
    ["a station's code to its quest", { id: ID, token: token(0x07) }, `/v1/quests/${ID}/complete`],
    ["a passport step's code to its step", { id: ID, token: token(0x04) }, `/v1/steps/${ID}/stamp`],
    ["a secret code to its stage", { id: ID, token: token(0x05) }, `/v1/categories/${ID}/reveal`],
    ["a player's code to the meetings", { id: "meet", token: MEET }, "/v1/meet"],
    ["a tag's code to the taps", { id: ID, token: "tag", tag: { uid: "04A1" } }, "/v1/taps"],
  ])("takes %s", async (_name, code, path) => {
    expect(await asked(code)).toMatchObject({ method: "POST", path });
  });

  it("tells a printed code from one on a station's screen", async () => {
    const printed = await asked({ id: ID, token: token(0x01) });
    expect(printed).toMatchObject({ body: { proof: { type: "qr", code: token(0x01) } } });
    const shown = await asked({ id: ID, token: token(0x07) });
    expect(shown).toMatchObject({ body: { proof: { type: "screen", code: token(0x07) } } });
  });

  it("sends where the player stands only when the phone knows it", async () => {
    const code = { id: ID, token: token(0x01) };
    const known = await asked(code, { position: HERE });
    expect(known).toMatchObject({ body: { proof: { position: HERE } } });
    expect(await asked(code)).not.toHaveProperty("body.proof.position");
  });

  it("sends everything that can pay with the caller's key, so a second try never pays twice", async () => {
    const paying: readonly ReadCode[] = [
      { id: ID, token: token(0x01) },
      { id: ID, token: token(0x04) },
      { id: "meet", token: MEET },
      { id: ID, token: "tag", tag: { uid: null } },
    ];
    for (const code of paying) {
      expect(await asked(code)).toMatchObject({ headers: { "idempotency-key": "key-1" } });
    }
  });
});
