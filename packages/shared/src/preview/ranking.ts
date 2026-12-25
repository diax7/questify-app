import { EMPTY_EQUIPMENT } from "#src/players/items";
import type { Avatar } from "#src/players/avatars";
import type { PreviewStanding, Sample } from "#src/preview/sample";

/** The player on the phone in the preview: nobody's name, face or number. */
export const SAMPLE_PLAYER = {
  id: "00000000-0000-4000-8000-000000000001",
  username: "noor",
  avatar: "explorer-hat",
  level: 4,
} as const;

/** The other players of the preview, made up as well, with the share of the event's points each one has. */
const RIVALS: readonly Readonly<{
  username: string;
  avatar: Avatar;
  level: number;
  share: number;
}>[] = [
  { username: "sara", avatar: "falcon", level: 9, share: 1 },
  { username: "omar", avatar: "camel", level: 7, share: 0.93 },
  { username: "lina", avatar: "owl", level: 6, share: 0.86 },
  { username: "khalid", avatar: "fox", level: 6, share: 0.72 },
  { username: "huda", avatar: "lantern", level: 5, share: 0.64 },
  { username: "yazan", avatar: "falcon", level: 4, share: 0.55 },
  { username: "maha", avatar: "owl", level: 3, share: 0.42 },
  { username: "faisal", avatar: "camel", level: 2, share: 0.3 },
];

/** How far the event has come for everybody else: nobody has points before it starts. */
const PACE: Readonly<Record<PreviewStanding, number>> = {
  before: 0,
  first: 0.3,
  halfway: 0.65,
  done: 0.95,
  after: 1,
};

/** What an event with no quest yet is measured by, so its ranking still has numbers on it. */
const EMPTY_EVENT_TOTAL = 100;

const toTens = (points: number): number => Math.round(points / 10) * 10;

export type Standing = Readonly<{ score: number; total: number }>;

/** The ranking of the event for the sample player: the made-up players, and this one where their points put them. */
export function rankingRows(sample: Sample, { score, total }: Standing) {
  const available = total === 0 ? EMPTY_EVENT_TOTAL : total;
  const rivals = RIVALS.map(({ share, ...player }) => ({
    ...player,
    score: toTens(available * PACE[sample.standing] * share),
    isMe: false,
  })).filter((rival) => rival.score > 0);
  const { username, avatar, level } = SAMPLE_PLAYER;
  const me = score > 0 ? [{ username, avatar, level, score, isMe: true }] : [];
  return [...me, ...rivals]
    .sort((a, b) => b.score - a.score)
    .map((row, index) => ({
      rank: index + 1,
      ...row,
      fullName: null,
      hidden: false,
      equipment: EMPTY_EQUIPMENT,
    }));
}

/** The sample player's place, or null before their first points. */
export const placeOfPlayer = (sample: Sample, standing: Standing): number | null =>
  rankingRows(sample, standing).find((row) => row.isMe)?.rank ?? null;

/** `GET /v1/events/{id}/ranking`. An event that shows places only sends no score at all (FR-1832). */
export function rankingBody(
  sample: Sample,
  standing: Standing,
  shows: Readonly<{ scores: boolean; today: boolean }>,
) {
  const rows = rankingRows(sample, standing).map(({ score, ...row }) =>
    shows.scores ? { ...row, score } : row,
  );
  const mine = rows.find((row) => row.isMe);
  return {
    rows,
    me: mine ?? null,
    total: rows.length,
    today: shows.today,
    names: "username",
    scores: shows.scores,
  };
}
