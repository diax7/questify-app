import { describe, expect, it } from "vitest";
import { publicPicturePath } from "#src/images/paths";
import { eventInvitationSchema, readEventInvitation } from "#src/join/invitation";

const FULL = {
  organizer: { name: "Najd Expo" },
  prizes: [{ rankFrom: 1, rankTo: 3, kind: "item", name: { ar: "كأس", en: "Cup" } }],
  rewards: [
    { id: "r-1", name: { ar: "قبعة", en: "Cap" }, price: 120, section: "merch", image: true },
  ],
  hasRules: true,
  quests: { count: 12, points: 640, kinds: ["scan_qr", "quiz"] },
  sponsors: [{ id: "s-1", name: { ar: "واحة", en: "Oasis" }, tier: "gold", logo: false }],
  branding: { accent: "sky", banner: "0a1b2c3d4e5f", logo: true },
  currency: { icon: "leaf" },
};
const NOTHING = {
  organizer: null,
  prizes: [],
  rewards: [],
  hasRules: false,
  quests: null,
  sponsors: [],
  branding: { accent: null, banner: null, logo: false },
  currency: { icon: "coin" },
};

describe("the event page's parts of the public card", () => {
  it("reads every part, and the server's shape accepts the same answer", () => {
    expect(readEventInvitation(FULL)).toEqual(FULL);
    expect(eventInvitationSchema.parse(FULL)).toEqual(FULL);
  });

  it("takes an answer with more in it than this build knows", () => {
    const newer = {
      ...FULL,
      parking: "north",
      organizer: { ...FULL.organizer, since: 2024 },
      rewards: [{ ...FULL.rewards[0], stock: 3 }],
    };
    expect(readEventInvitation(newer)).toEqual(FULL);
    expect(eventInvitationSchema.parse(newer)).toEqual(FULL);
  });

  it.each([undefined, null, "event", 7, [], {}])("reads %j as an event with no parts", (value) => {
    expect(readEventInvitation(value)).toEqual(NOTHING);
  });

  it.each(Object.keys(FULL))("leaves out %s alone when it is missing or damaged", (part) => {
    const gone: Record<string, unknown> = { ...FULL };
    delete gone[part];
    const expected = { ...FULL, [part]: NOTHING[part as keyof typeof NOTHING] };
    expect(readEventInvitation(gone)).toEqual(expected);
    expect(readEventInvitation({ ...FULL, [part]: 7 })).toEqual(expected);
  });

  it("drops one damaged entry of a list and keeps the others", () => {
    const [prize] = FULL.prizes;
    const [reward] = FULL.rewards;
    const [sponsor] = FULL.sponsors;
    expect(
      readEventInvitation({
        ...FULL,
        prizes: [{ ...prize, name: null }, prize],
        rewards: [reward, { ...reward, price: "120" }],
        sponsors: [null, sponsor],
      }),
    ).toEqual(FULL);
  });

  it("shows Questify's own colour for an accent this build does not know", () => {
    const read = readEventInvitation({ ...FULL, branding: { ...FULL.branding, accent: "neon" } });
    expect(read.branding).toEqual({ accent: null, banner: "0a1b2c3d4e5f", logo: true });
  });

  it("keeps the number of quests when an older server names no kinds, or sends damaged ones", () => {
    const { kinds: _none, ...older } = FULL.quests;
    for (const quests of [older, { ...older, kinds: 7 }, { ...older, kinds: ["quiz", null] }]) {
      expect(readEventInvitation({ ...FULL, quests }).quests).toEqual({ ...older, kinds: [] });
    }
  });

  it.each(["ruby", null, 7, undefined])("shows the usual coin for %j", (icon) => {
    expect(readEventInvitation({ ...FULL, currency: { icon } }).currency).toEqual({ icon: "coin" });
  });

  it("names each picture of the one public door", () => {
    expect(publicPicturePath("NAJD1", "banner")).toBe("/v1/public/events/NAJD1/images/banner");
    expect(publicPicturePath("NAJD1", "prize-r-1")).toBe(
      "/v1/public/events/NAJD1/images/prize-r-1",
    );
  });
});
