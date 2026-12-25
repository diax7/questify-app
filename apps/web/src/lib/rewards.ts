import { toLocalInput } from "@questify/shared";
import { pinIsValid, pinTyped } from "#src/lib/coordinates.ts";
import { isTime } from "#src/lib/wall-clock.ts";

type Bilingual = Readonly<{ ar: string | null; en: string | null }>;

export const REWARD_KINDS = ["item", "experience", "digital"] as const;
export const SECTIONS = ["featured", "merch", "food", "experiences"] as const;
export type RewardKind = (typeof REWARD_KINDS)[number];
export type Section = (typeof SECTIONS)[number];

/** A reward as `GET …/events/{eventId}/rewards` answers it (API.md). */
export type RewardView = Readonly<{
  id: string;
  kind: RewardKind;
  name: Bilingual;
  description: Bilingual;
  price: number;
  stock: number;
  unitsOut: number;
  stockLeft: number;
  perPlayerLimit: number | null;
  opensAt: string | null;
  closesAt: string | null;
  section: Section | null;
  tags: Readonly<{ new: boolean; limited: boolean }>;
  /** A digital reward whose codes run low, or that has none yet (FR-512). */
  lowCodes: boolean;
  /** Its own picture's id (ADR-829); players see the drawn one of its kind while there is none. */
  image: string | null;
}>;

export const HANDOVER_CONFIRM = ["collect_first", "desk_offer"] as const;
export type HandoverConfirm = (typeof HANDOVER_CONFIRM)[number];

/** The most characters of the desk's place, in each language. */
export const DESK_PLACE_LIMIT = 200;

/** At most this many opening windows, as the API takes them. */
export const DESK_WINDOWS = 14;

/** The prize desk as the API answers it (FR-1716): hours are instants, or null when the desk is always open. */
export type DeskView = Readonly<{
  location: Bilingual;
  pin: Readonly<{ lat: number; lng: number }> | null;
  hours: ReadonlyArray<Readonly<{ opensAt: string; closesAt: string }>> | null;
}>;

/** The shop's state now, as the API answers it (`shop_state`, ADR-048). */
export type ShopState = "not_open" | "open" | "closed";

export type ShopSettings = Readonly<{
  /** The shop's state now and when it closes (the event's end plus `daysAfter`; null without an end), T-410. */
  state: ShopState;
  closesAt: string | null;
  pickupMinutes: number;
  daysAfter: number;
  rules: Bilingual;
  spendLowersRank: boolean;
  desk: DeskView;
  handoverConfirm: HandoverConfirm;
  /** Prize reservation (FR-1834, ADR-397): Off sells items and experiences at the desk after a My QR scan. */
  reservation: boolean;
}>;

/** What the reward form holds: times as the wall clock in the event's zone, empty when not set; "" for no limit. */
export type RewardDraft = Readonly<{
  kind: RewardKind;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  price: number;
  stock: number;
  perPlayerLimit: string;
  opensAt: string;
  closesAt: string;
  section: Section | "";
  tagNew: boolean;
  tagLimited: boolean;
  image: string | null;
}>;

export function blankReward(): RewardDraft {
  return {
    kind: "item",
    nameAr: "",
    nameEn: "",
    descriptionAr: "",
    descriptionEn: "",
    price: 100,
    stock: 10,
    perPlayerLimit: "",
    opensAt: "",
    closesAt: "",
    section: "",
    tagNew: false,
    tagLimited: false,
    image: null,
  };
}

export function rewardDraftOf(reward: RewardView, timeZone: string): RewardDraft {
  const local = (iso: string | null) => (iso === null ? "" : toLocalInput(new Date(iso), timeZone));
  return {
    kind: reward.kind,
    nameAr: reward.name.ar ?? "",
    nameEn: reward.name.en ?? "",
    descriptionAr: reward.description.ar ?? "",
    descriptionEn: reward.description.en ?? "",
    price: reward.price,
    stock: reward.stock,
    perPlayerLimit: reward.perPlayerLimit === null ? "" : String(reward.perPlayerLimit),
    opensAt: local(reward.opensAt),
    closesAt: local(reward.closesAt),
    section: reward.section ?? "",
    tagNew: reward.tags.new,
    tagLimited: reward.tags.limited,
    image: reward.image,
  };
}

const fieldsOf = (draft: RewardDraft): Record<string, unknown> => ({
  name: { ar: draft.nameAr, en: draft.nameEn },
  description: { ar: draft.descriptionAr, en: draft.descriptionEn },
  price: draft.price,
  stock: draft.stock,
  perPlayerLimit: draft.perPlayerLimit === "" ? null : Number(draft.perPlayerLimit),
  opensAt: draft.opensAt === "" ? null : draft.opensAt,
  closesAt: draft.closesAt === "" ? null : draft.closesAt,
  section: draft.section === "" ? null : draft.section,
  tags: { new: draft.tagNew, limited: draft.tagLimited },
  image: draft.image,
});

/** The body to create a reward: everything, with its kind. A digital reward has no stock to send: its codes are it. */
export function createRewardBody(draft: RewardDraft): Record<string, unknown> {
  const { stock: _codes, ...withoutStock } = fieldsOf(draft);
  return draft.kind === "digital"
    ? { kind: draft.kind, ...withoutStock }
    : { kind: draft.kind, ...fieldsOf(draft) };
}

/** The body to edit a reward: only what changed (the kind never changes). */
export function editRewardBody(draft: RewardDraft, before: RewardDraft): Record<string, unknown> {
  const now = fieldsOf(draft);
  const then = fieldsOf(before);
  return Object.fromEntries(
    Object.entries(now).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(then[key]),
    ),
  );
}

/** Whether a new item reward is blocked until the prize desk's place is set (FR-1716); an edit never is. */
export const needsPrizeDesk = (kind: RewardKind, editing: boolean, deskSet: boolean): boolean =>
  !editing && kind === "item" && !deskSet;

export type RewardField = "name" | "price" | "stock" | "perPlayerLimit" | "opensAt" | "closesAt";

const between = (value: number, low: number, high: number) =>
  Number.isInteger(value) && value >= low && value <= high;

/**
 * The fields the API would refuse, checked before sending with the same ranges (API.md), in the order it checks them.
 * `unitsOut` is what is reserved now: the stock may not go below it. Empty when the draft is fine.
 */
export const rewardProblems = (draft: RewardDraft, unitsOut = 0): readonly RewardField[] =>
  REFUSALS.filter(([, refused]) => refused(draft, unitsOut)).map(([field]) => field);

/** The first of them. */
export const rewardProblem = (draft: RewardDraft, unitsOut = 0): RewardField | undefined =>
  rewardProblems(draft, unitsOut)[0];

const stockRefused = (draft: RewardDraft, unitsOut: number): boolean =>
  draft.kind !== "digital" && !between(draft.stock, Math.max(0, unitsOut), 100_000);

const limitRefused = (limit: string): boolean => limit !== "" && !between(Number(limit), 1, 100);

const timeRefused = (typed: string): boolean => typed !== "" && !isTime(typed);

const endRefused = ({ opensAt, closesAt }: RewardDraft): boolean =>
  timeRefused(closesAt) || (opensAt !== "" && closesAt !== "" && closesAt <= opensAt);

/** The refusals in the order the API checks them; the first one that holds is the field to fix. */
const REFUSALS: readonly (readonly [
  RewardField,
  (draft: RewardDraft, unitsOut: number) => boolean,
])[] = [
  ["name", (draft) => draft.nameAr.trim() === "" && draft.nameEn.trim() === ""],
  ["price", (draft) => !between(draft.price, 1, 1_000_000)],
  ["stock", stockRefused],
  ["perPlayerLimit", (draft) => limitRefused(draft.perPlayerLimit)],
  ["opensAt", (draft) => timeRefused(draft.opensAt)],
  ["closesAt", endRefused],
];

export type ShopField = "pickupMinutes" | "daysAfter" | "daysAfterShorter";

/**
 * The shop settings' ranges (ADR-048, ADR-049): pickup 15 minutes to 7 days, the shop 0 to 30 days after the end. After
 * the event ended, `afterEnd` carries the days the shop has now, and fewer is refused before sending (ADR-336: players
 * were shown the date, so the window only grows).
 */
export function shopProblem(
  settings: ShopSettings,
  afterEnd?: Readonly<{ storedDays: number }>,
): ShopField | undefined {
  if (!between(settings.pickupMinutes, 15, 10_080)) {
    return "pickupMinutes";
  }
  if (!between(settings.daysAfter, 0, 30)) {
    return "daysAfter";
  }
  return afterEnd !== undefined && settings.daysAfter < afterEnd.storedDays
    ? "daysAfterShorter"
    : undefined;
}

/** How the days after the end may change here: freely before the end, only longer after it, not at all once closed. */
export type DaysRule = "free" | "onlyLonger" | "frozen";

/** The form's check: the ranges, and after the end (`onlyLonger`) no fewer days than the loaded settings have. */
export function shopDraftProblem(
  draft: ShopSettings,
  loaded: ShopSettings,
  rule: DaysRule,
): ShopField | undefined {
  return shopProblem(draft, rule === "onlyLonger" ? { storedDays: loaded.daysAfter } : undefined);
}

/** True for either problem with the days field, so it is marked invalid. */
export const daysFieldInvalid = (problem: ShopField | undefined): boolean =>
  problem === "daysAfter" || problem === "daysAfterShorter";

export function daysRule(shop: ShopSettings, ended: boolean): DaysRule {
  if (shop.state === "closed") {
    return "frozen";
  }
  return ended ? "onlyLonger" : "free";
}

/** The settings one form changes, as the API takes them: rules left empty go as empty text, which clears them. */
const shopBody = ({
  pickupMinutes,
  daysAfter,
  rules,
  spendLowersRank,
  reservation,
}: ShopSettings) => ({
  pickupMinutes,
  daysAfter,
  rules: { ar: rules.ar ?? "", en: rules.en ?? "" },
  spendLowersRank,
  reservation,
});

/**
 * The body of `PUT …/shop`: only what is different from `saved`, the settings as they were last read. The API keeps a
 * setting that is left out, so what a co-editor changed meanwhile stays, and the days of a closed shop are never sent
 * (ADR-336). The rules are one setting: both languages go as soon as one is different, since the API reads a language
 * left out of them as empty.
 */
export function shopRequest(settings: ShopSettings, saved: ShopSettings): Record<string, unknown> {
  const before: Readonly<Record<string, unknown>> = shopBody(saved);
  return Object.fromEntries(
    Object.entries(shopBody(settings)).filter(
      ([field, value]) => JSON.stringify(value) !== JSON.stringify(before[field]),
    ),
  );
}

/** True when this save turns prize reservation Off, which asks first and names the prizes still held (FR-1834). */
export const turnsReservationOff = (draft: ShopSettings, loaded: ShopSettings): boolean =>
  loaded.reservation && !draft.reservation;

/**
 * True when the prize desk's last window ends before the shop closes (ADR-338): items and experiences stop there, while
 * digital rewards stay until the close. False for a desk open the whole time, for a shop without a close date, and
 * once the shop has closed (nothing is left to warn about).
 */
export function deskEndsBeforeClose(shop: ShopSettings): boolean {
  const hours = shop.desk.hours;
  if (shop.state === "closed" || shop.closesAt === null || hours === null || hours.length === 0) {
    return false;
  }
  const lastEnd = Math.max(...hours.map((window) => Date.parse(window.closesAt)));
  return lastEnd < Date.parse(shop.closesAt);
}

/** At most this many codes in one upload, as the API takes them (API.md). */
export const CODES_PER_UPLOAD = 5000;
const CODE_MAX_LENGTH = 200;
const CONTROL = /\p{Cc}/u;

export type CodesProblem = "empty" | "tooMany" | "badCode";

/**
 * The codes in pasted text or a text/CSV file, one per line (a Windows line end too), blank lines dropped. The API
 * normalizes and checks each again; this names the problem before sending.
 */
export function parseCodes(
  text: string,
): Readonly<{ codes: string[] } | { problem: CodesProblem }> {
  const codes = text
    .split(/\r?\n/)
    .map((line) => line.normalize("NFC").trim())
    .filter((line) => line !== "");
  if (codes.length === 0) {
    return { problem: "empty" };
  }
  if (codes.length > CODES_PER_UPLOAD) {
    return { problem: "tooMany" };
  }
  if (codes.some((code) => code.length > CODE_MAX_LENGTH || CONTROL.test(code))) {
    return { problem: "badCode" };
  }
  return { codes };
}

/**
 * A CSV file's first column, one line each (a quoted cell loses its quotes), so `CODE1,10 SAR` uploads `CODE1`. Pasted
 * text keeps whole lines: a code may hold a comma.
 */
export function firstColumn(csv: string): string {
  return csv
    .split(/\r?\n/)
    .map((line) => {
      const cell = line.startsWith('"')
        ? (/^"((?:[^"]|"")*)"/.exec(line)?.[1] ?? "")
        : line.split(",")[0];
      return (cell ?? "").replaceAll('""', '"');
    })
    .join("\n");
}

/** The digital rewards to warn about (FR-512), in the list's order. */
export function lowCodeRewards(rewards: readonly RewardView[]): RewardView[] {
  return rewards.filter((reward) => reward.lowCodes);
}

/** At most this many of a reward are left when the team is told: a tenth of its stock, and always the last one. */
export const runsLow = ({ stock, stockLeft }: Pick<RewardView, "stock" | "stockLeft">): boolean =>
  stock > 0 && stockLeft <= Math.max(1, Math.ceil(stock * 0.1));

/** True once the desk has a place: item rewards need it (FR-1716). */
export const deskIsSet = (desk: DeskView): boolean =>
  (desk.location.ar ?? "").trim() !== "" || (desk.location.en ?? "").trim() !== "";

/** One opening window in the form: the wall clock in the event's zone. */
export type WindowDraft = Readonly<{ opensAt: string; closesAt: string }>;

/** What the desk form holds: the pin as typed, the hours switch and its windows (ADR-150). */
export type DeskDraft = Readonly<{
  locationAr: string;
  locationEn: string;
  lat: string;
  lng: string;
  hoursOn: boolean;
  windows: readonly WindowDraft[];
  confirm: HandoverConfirm;
}>;

export function deskDraftOf(shop: ShopSettings, timeZone: string): DeskDraft {
  const local = (iso: string) => toLocalInput(new Date(iso), timeZone);
  return {
    locationAr: shop.desk.location.ar ?? "",
    locationEn: shop.desk.location.en ?? "",
    lat: shop.desk.pin === null ? "" : String(shop.desk.pin.lat),
    lng: shop.desk.pin === null ? "" : String(shop.desk.pin.lng),
    hoursOn: shop.desk.hours !== null,
    windows: (shop.desk.hours ?? []).map((w) => ({
      opensAt: local(w.opensAt),
      closesAt: local(w.closesAt),
    })),
    confirm: shop.handoverConfirm,
  };
}

/** The same wall-clock time a day later ("2030-01-31T16:00" → "2030-02-01T16:00"). */
export function nextDay(local: string): string {
  const day = new Date(`${local.slice(0, 10)}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return `${day.toISOString().slice(0, 10)}${local.slice(10)}`;
}

/** A new window: the day after the last one, or empty to fill in. */
export function nextWindow(windows: readonly WindowDraft[]): WindowDraft {
  const last = windows.at(-1);
  if (last === undefined || last.opensAt === "" || last.closesAt === "") {
    return { opensAt: "", closesAt: "" };
  }
  return { opensAt: nextDay(last.opensAt), closesAt: nextDay(last.closesAt) };
}

export type DeskField = "deskPin" | "deskHours";

/**
 * The first part the API would refuse (API.md): a pin needs both numbers in range; with hours on, 1 to 14 windows,
 * each filled, closing after it opens, in order and not overlapping. Undefined when the draft is fine.
 */
export function deskProblem(draft: DeskDraft): DeskField | undefined {
  if (!pinIsValid(draft.lat, draft.lng)) {
    return "deskPin";
  }
  if (!draft.hoursOn) {
    return undefined;
  }
  return windowsAreValid(draft.windows) ? undefined : "deskHours";
}

const windowIsBroken = ({ opensAt, closesAt }: WindowDraft): boolean =>
  !isTime(opensAt) || !isTime(closesAt) || closesAt <= opensAt;

/** 1 to 14 windows, each filled and closing after it opens, in order and not overlapping. */
function windowsAreValid(windows: readonly WindowDraft[]): boolean {
  if (windows.length === 0 || windows.length > DESK_WINDOWS) {
    return false;
  }
  let previous = "";
  for (const window of windows) {
    if (windowIsBroken(window) || window.opensAt < previous) {
      return false;
    }
    previous = window.closesAt;
  }
  return true;
}

/** The desk's part of `PUT …/shop`: hours off sends null; an empty name clears it. */
export function deskRequest(draft: DeskDraft): Record<string, unknown> {
  return {
    desk: {
      location: { ar: draft.locationAr, en: draft.locationEn },
      pin: pinTyped(draft.lat, draft.lng)
        ? { lat: Number(draft.lat), lng: Number(draft.lng) }
        : null,
      hours: draft.hoursOn
        ? draft.windows.map((w) => ({ opensAt: w.opensAt, closesAt: w.closesAt }))
        : null,
    },
    handoverConfirm: draft.confirm,
  };
}

/** A reward's name in the page's language, else the other one, else empty. */
export const rewardNameIn = (reward: Pick<RewardView, "name">, language: "ar" | "en"): string =>
  reward.name[language] ?? reward.name[language === "ar" ? "en" : "ar"] ?? "";
