import { MARKETING_TEXT_VERSION } from "@questify/shared";
import type { Caller } from "#test/expedition/client";
import { GUEST_NAMES, type PlayerName } from "#test/expedition/people";
import type { Stage } from "#test/expedition/stage";

/** What the players told Questify about themselves, and what they wear. Maha has not been asked anything yet. */

type Named = Exclude<PlayerName, "Maha">;
const NAMES: readonly Named[] = ["Noura", "Fahad", ...GUEST_NAMES];

/** Everyone else lives in Riyadh. */
const HOMES: Partial<Record<Named, string>> = {
  LamaS: "sa-jeddah",
  Jood: "sa-jeddah",
  Wejdan: "sa-jeddah",
  Aseel: "sa-abha",
  Munira: "sa-abha",
  Turki_A: "sa-dammam",
};
const LIKES: Readonly<Record<string, readonly Named[]>> = {
  culture: ["Noura", "Rakan", "Hessa", "Munira", "Abdulaziz", "Dana_K", "Reem_RUH", "Aseel"],
  food: ["Noura", "Yazeed", "LamaS", "Munira", "Nasser77", "Saud_99"],
  family: ["Noura", "Nasser77", "Abdulaziz", "Sultana", "Ghada_H", "LamaS"],
  gaming: ["Turki_A", "Bader21", "Saud_99", "Ziyad", "Yazeed"],
  music: ["Jood", "Layan", "Shahad", "Wejdan"],
  sport: ["Faisal10", "Khalid_M", "Omar_Q", "Turki_A", "Rakan"],
};
/** Who said no to news from Questify. */
const QUIET: readonly Named[] = ["Majed", "Khalid_M", "Sultana", "Meshal08", "Ghada_H", "Faisal10"];
/** Items they earned with their level. */
const WEARS: Partial<Record<Named, object>> = {
  Noura: { frameId: "level-2", titleId: "level-3" },
  Rakan: { frameId: "level-2", titleId: "level-5", characterId: "level-4" },
  LamaS: { titleId: "level-5" },
  Dana_K: { frameId: "level-2", titleId: "level-3" },
  Yazeed: { characterId: "level-4" },
  Hessa: { frameId: "level-2" },
};

async function settleIn(player: Caller, name: Named): Promise<void> {
  const news = !QUIET.includes(name);
  await player("PUT", "/v1/me/marketing", {
    textVersion: MARKETING_TEXT_VERSION,
    method: "signup",
    channels: { push: news, email: news },
  });
  const interests = Object.keys(LIKES).filter((interest) => LIKES[interest]?.includes(name));
  await player("PUT", "/v1/me/preferences", { cityId: HOMES[name] ?? "sa-riyadh", interests });
  await player("POST", "/v1/me/questify/sync", {});
  const worn = WEARS[name];
  if (worn !== undefined) await player("PATCH", "/v1/me", worn);
}

export async function fillProfiles({ playerAs }: Stage): Promise<void> {
  await Promise.all(NAMES.map(async (name) => settleIn(await playerAs(name), name)));
}

type Notices = Readonly<{ items: readonly { id: number; kind: string }[] }>;
/** Noura's own corner: two players she blocked, her level items already seen, and eight notices, the older ones read. */
export async function settleNoura({ owner, players, playerAs }: Stage): Promise<void> {
  const noura = await playerAs("Noura");
  for (const username of ["Meshal08", "Majed"]) {
    await noura("POST", "/v1/me/blocks", { username });
  }
  await noura("POST", "/v1/me/locker/seen", { itemIds: ["level-2", "level-3", "level-4"] });
  await owner.query(
    `DELETE FROM notification n USING notice c
     WHERE c.id = n.notice_id AND c.kind = 'poll_sent' AND n.player_id = $1`,
    [players.Noura],
  );
  const { items } = await noura<Notices>("GET", "/v1/me/notifications");
  const ids = items.filter(({ kind }) => READ_KINDS.includes(kind)).map(({ id }) => id);
  await noura("POST", "/v1/me/notifications/read", { ids });
}
const READ_KINDS: readonly string[] = ["community_step", "announcement"];
