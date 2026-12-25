import type { PreviewReward, PreviewTeam } from "@questify/shared";
import type { RewardDraft } from "#src/lib/rewards.ts";
import { typedTime } from "#src/lib/typed-preview.ts";

/** A new reward has no id yet; on the phone it needs one, and this is nobody else's. */
const NEW_ID = "00000000-0000-4000-8000-000000000001";

const whole = (value: number): number => (Number.isFinite(value) ? Math.max(0, value) : 0);

const textOrNull = (text: string): string | null => (text.trim() === "" ? null : text);

/** What is left of it on the phone. A digital reward stands there as it will once it has codes. */
function leftOf({ kind, stock }: RewardDraft, stockLeft: number | null, unitsOut: number): number {
  return kind === "digital"
    ? Math.max(1, stockLeft ?? 0)
    : Math.max(0, whole(stock) - whole(unitsOut));
}

/** The reward a form is about, for the shop on the live phone. `name` stands there while none is typed. */
export type OnPhone = Readonly<{
  id: string | null;
  draft: RewardDraft;
  unitsOut: number;
  /** What a saved digital reward has left; null for a new one. */
  stockLeft: number | null;
  name: Readonly<{ ar: string; en: string }>;
  zone: string;
}>;

function shown({ id, draft, unitsOut, stockLeft, name, zone }: OnPhone): PreviewReward {
  const named = textOrNull(draft.nameAr) !== null || textOrNull(draft.nameEn) !== null;
  return {
    id: id ?? NEW_ID,
    kind: draft.kind,
    name: named ? { ar: textOrNull(draft.nameAr), en: textOrNull(draft.nameEn) } : name,
    description: { ar: textOrNull(draft.descriptionAr), en: textOrNull(draft.descriptionEn) },
    price: whole(draft.price),
    stockLeft: leftOf(draft, stockLeft, unitsOut),
    perPlayerLimit: draft.perPlayerLimit === "" ? null : whole(Number(draft.perPlayerLimit)),
    opensAt: typedTime(draft.opensAt, zone),
    closesAt: typedTime(draft.closesAt, zone),
    section: draft.section === "" ? null : draft.section,
    tags: { new: draft.tagNew, limited: draft.tagLimited },
    image: draft.image,
  };
}

/** What the team holds, with the reward of an open form as it is typed: in its own place, or as the first when it is new. */
export function withReward(team: PreviewTeam, about: OnPhone): PreviewTeam {
  const typed = shown(about);
  return {
    ...team,
    rewards:
      about.id === null
        ? [typed, ...team.rewards]
        : team.rewards.map((reward) => (reward.id === about.id ? typed : reward)),
  };
}
