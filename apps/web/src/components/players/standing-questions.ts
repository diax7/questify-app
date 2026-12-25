import type { Translate } from "#src/lib/language.ts";

/**
 * What the owner asks themself before they change how somebody stands in the event, and the change itself. Taking
 * something away is `danger`: a red button, the focus on Cancel. Giving it back is not.
 */
export type StandingQuestion = Readonly<{
  title: string;
  body: string;
  /** The word on its button. */
  go: string;
  tone?: "danger";
  call: Readonly<{ method: "PUT"; path: string; payload: object }>;
  /** What is said once it is done. */
  says: string;
}>;

/** Whoever it is about: their enrollment, and the name as the page writes it. */
type Who = Readonly<{ id: string; name: string }>;

/** Pausing what a player can redeem (FR-518), or letting them redeem again. */
export function pauseQuestion({ id, name }: Who, paused: boolean, t: Translate): StandingQuestion {
  const call = {
    method: "PUT",
    path: `/players/${id}/redeem-pause`,
    payload: { paused },
  } as const;
  return paused
    ? {
        title: t("flags.pauseTitle", { name }),
        body: t("flags.pauseBody"),
        go: t("flags.pause"),
        tone: "danger",
        call,
        says: t("flags.paused", { name }),
      }
    : {
        title: t("flags.resumeTitle", { name }),
        body: t("flags.resumeBody"),
        go: t("flags.resume"),
        call,
        says: t("flags.resumed", { name }),
      };
}

/** Banning a player (FR-321), or lifting the ban. */
export function banQuestion({ id, name }: Who, banned: boolean, t: Translate): StandingQuestion {
  const call = { method: "PUT", path: `/players/${id}/ban`, payload: { banned } } as const;
  return banned
    ? {
        title: t("players.banTitle", { name }),
        body: t("players.banBody"),
        go: t("players.ban"),
        tone: "danger",
        call,
        says: t("players.banned", { name }),
      }
    : {
        title: t("players.unbanTitle", { name }),
        body: t("players.unbanBody"),
        go: t("players.unban"),
        call,
        says: t("players.unbanned", { name }),
      };
}
