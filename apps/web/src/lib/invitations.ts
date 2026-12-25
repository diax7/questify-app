import {
  INVITATION_END_REASONS,
  INVITATION_EVENT_REASONS,
  INVITATION_MAX_SIZE,
  INVITATION_MIN_SIZE,
  formatEventTime,
  formatNumber,
  invitationCampaignsSchema,
  joinList,
  toInstant,
  type City,
  type Interest,
  type InvitationCampaign,
  type InvitationCampaigns,
  type InvitationCount,
  type InvitationHistory,
  type InvitationNameIssue,
  type InvitationRequestBody,
  type Language,
  type MessageKey,
} from "@questify/shared";
import { cityName } from "#src/lib/cities.ts";
import { interestName } from "#src/lib/interests.ts";
import type { Translate } from "#src/lib/language.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { SAUDI_ZONE } from "#src/lib/saudi-time.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** Where an event's requests are asked for, read and taken back, after the event's own address (T-409). */
export const CAMPAIGNS = "/invitation-campaigns";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** The event's requests and whether the platform switch is on; undefined when the answer is not the expected shape. */
export function readCampaigns(body: unknown): InvitationCampaigns | undefined {
  const parsed = invitationCampaignsSchema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

/** Whether the event page should link to Invitations: only when the list was read and the platform switch is on. */
export function invitationsOpen(result: PostResult): boolean {
  return result.ok && readCampaigns(result.body)?.enabled === true;
}

/** A moment for people in Riyadh time, with the zone named (the quiet hours and the send times are Riyadh hours). */
export const riyadhTime = (iso: string, language: Language): string =>
  formatEventTime(new Date(iso), SAUDI_ZONE, language);

/** The count an organizer may see, in words: "Fewer than 10", "120+", or "Not published yet". */
export function countText(count: InvitationCount, language: Language, t: Translate): string {
  if (count === null) {
    return t("invCampaign.count.none");
  }
  if ("fewerThan" in count) {
    return t("invCampaign.count.fewer", { count: count.fewerThan });
  }
  return t("invCampaign.count.atLeast", { count: formatNumber(count.atLeast, language) });
}

/** Whole numbers only, read from what was typed: anything else is not a count. */
export function wholeNumber(text: string): number {
  const typed = text.trim();
  return /^\d{1,7}$/.test(typed) ? Number(typed) : Number.NaN;
}

/** Whom the owner wants invited, as it is typed. */
export type RequestTyped = Readonly<{
  cityId: string;
  interests: readonly string[];
  history: InvitationHistory;
  /** `NaN` until there is a number. */
  size: number;
  /** Riyadh time, `YYYY-MM-DDTHH:mm`, or empty. */
  sendAfter: string;
}>;

export const NEW_REQUEST: RequestTyped = {
  cityId: "",
  interests: [],
  history: "none",
  size: Number.NaN,
  sendAfter: "",
};

/** The earliest send as the API takes it: null for none, undefined for what is no time. */
function sendAfterOf(typed: string): string | null | undefined {
  try {
    return typed === "" ? null : toInstant(typed, SAUDI_ZONE).toISOString();
  } catch {
    return undefined;
  }
}

export type RequestField = "size" | "sendAfter";

/** The fields the API would refuse; it checks the same bounds. */
export const requestProblems = ({ size, sendAfter }: RequestTyped): readonly RequestField[] => [
  ...(Number.isInteger(size) && size >= INVITATION_MIN_SIZE && size <= INVITATION_MAX_SIZE
    ? []
    : (["size"] as const)),
  ...(sendAfterOf(sendAfter) === undefined ? (["sendAfter"] as const) : []),
];

export const requestBody = (typed: RequestTyped): InvitationRequestBody => ({
  cityId: typed.cityId === "" ? null : typed.cityId,
  interests: [...typed.interests],
  history: typed.history,
  size: typed.size,
  sendAfter: sendAfterOf(typed.sendAfter) ?? null,
});

/** Whether the owner can still take it back: nothing has gone out. */
export const waits = ({ state }: Pick<InvitationCampaign, "state">): boolean =>
  state === "requested" || state === "approved";

/** Whether another one can be asked for: an event has one request on its way at a time. */
export const canAsk = ({ enabled, campaigns }: InvitationCampaigns): boolean =>
  enabled && !campaigns.some((one) => waits(one) || one.state === "sending");

/** Whom it asks for, in a few words: the city and the interests; without them, which past events count, or anyone. */
export function invitedWords(
  { cityId, interests, history }: Pick<InvitationCampaign, "cityId" | "interests" | "history">,
  known: Readonly<{ cities: readonly City[]; interests: readonly Interest[] }>,
  language: Language,
  t: Translate,
): string {
  const city = known.cities.find(({ id }) => id === cityId);
  const liked = interests.map((id) => {
    const interest = known.interests.find((one) => one.id === id);
    return interest === undefined ? id : interestName(interest, language);
  });
  const words = [city === undefined ? cityId : cityName(city, language), ...liked];
  const named = words.filter((word) => word !== null);
  return named.length === 0 ? t(`invCampaign.history.${history}`) : joinList(named, language);
}

/** The words for how a request ended. */
export const END_REASON_KEYS: Readonly<
  Record<(typeof INVITATION_END_REASONS)[number], MessageKey>
> = {
  owner: "invCampaign.end.owner",
  admin: "invCampaign.end.admin",
  too_small: "invCampaign.end.tooSmall",
  event_changed: "invCampaign.end.eventChanged",
  event_over: "invCampaign.end.eventOver",
};

/** The words for why an event cannot take invitations. */
export const NOT_ELIGIBLE_KEYS: Readonly<
  Record<(typeof INVITATION_EVENT_REASONS)[number], MessageKey>
> = {
  not_public: "invCampaign.notEligible.notPublic",
  not_running: "invCampaign.notEligible.notRunning",
  ends_soon: "invCampaign.notEligible.endsSoon",
  link_off: "invCampaign.notEligible.linkOff",
  guest_list_only: "invCampaign.notEligible.guestListOnly",
  email_domains: "invCampaign.notEligible.emailDomains",
};

/** The words for why a name cannot go in an SMS. */
export const NAME_REASON_KEYS: Readonly<Record<InvitationNameIssue, MessageKey>> = {
  control_characters: "invCampaign.nameReason.controlCharacters",
  looks_like_address: "invCampaign.nameReason.looksLikeAddress",
  looks_like_phone: "invCampaign.nameReason.looksLikePhone",
};

const NAME_PROBLEMS: Readonly<Record<Language, MessageKey>> = {
  ar: "invCampaign.nameProblem.ar",
  en: "invCampaign.nameProblem.en",
};

const detailsOf = (body: unknown): Record<string, unknown> =>
  isRecord(body) && isRecord(body["details"]) ? body["details"] : {};

/** "The event's Arabic name can't go in a text message: it looks like a phone number", from `event_name`'s details. */
function nameRefusalText(details: Record<string, unknown>, t: Translate): string | undefined {
  const problem = Object.entries(NAME_PROBLEMS).find(([one]) => one === details["language"]);
  const reason = Object.entries(NAME_REASON_KEYS).find(([one]) => one === details["reason"]);
  return problem === undefined || reason === undefined
    ? undefined
    : t(problem[1], { reason: t(reason[1]) });
}

/**
 * The words for the two refusals that name what to fix in the event (an event the invitations cannot cover, a name the
 * SMS cannot carry); undefined for every other answer. Shared by the request and the approval.
 */
export function eventRefusalText(body: unknown, t: Translate): string | undefined {
  const code = errorCodeOf(body);
  const details = detailsOf(body);
  if (code === "event_name") {
    return nameRefusalText(details, t);
  }
  if (code !== "event_not_eligible") {
    return undefined;
  }
  const reason = INVITATION_EVENT_REASONS.find((one) => one === details["reason"]);
  return reason === undefined ? undefined : t(NOT_ELIGIBLE_KEYS[reason]);
}

/** The page's own words for a refused request: what to put right in the event; undefined for every other answer. */
export function requestRefusalText(body: unknown, t: Translate): string | undefined {
  const refusal = eventRefusalText(body, t);
  return refusal !== undefined && errorCodeOf(body) === "event_name"
    ? `${refusal} ${t("invCampaign.nameFix")}`
    : refusal;
}
