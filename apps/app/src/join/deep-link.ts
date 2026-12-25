import { parseJoinLink } from "@questify/shared";
import { rehearsalInLink } from "#src/join/rehearsal-link.ts";
import { inviteTokenOf } from "#src/operator/station.ts";

/** The app link `questify://operator-invite/{token}` as Expo Router hands it over: its path alone. */
const INVITE_PATH = /^\/?operator-invite\/([A-Za-z0-9_-]{50})$/;
/** `/{ar|en}/e/{CODE}` and the event's rules under it, as a path alone or behind the app's own `questify://`. */
const JOIN_PATH =
  /^(?:questify:\/\/)?\/?(?:ar|en)\/e\/([A-Za-z0-9]{4,12})(?:\/rules)?\/?(?:[?#].*)?$/;
/** The link names the page with the event's rules: the card opens at them (R1). */
const RULES = /^[^?#]*\/rules\/?(?:[?#]|$)/;

/**
 * Where an incoming link opens the app (FR-103). The system hands it over as a full URL, or as its path alone; the join
 * link, the page with the event's rules and the QR code of a rehearsal (T-211) open the join card. A bare code is not
 * read from a path: a short segment of some other link must never become an event code.
 */
export function routeForIncoming(incoming: string): string {
  // An operator invite (T-204): the web page's app link, or the dashboard's `/op#` address on a universal link.
  const invite = inviteTokenOf(incoming) ?? INVITE_PATH.exec(incoming)?.[1];
  if (invite !== undefined && invite !== null) {
    return `/operator-invite/${invite}`;
  }
  const rehearsal = rehearsalInLink(incoming);
  if (rehearsal !== null) return `/join/${rehearsal}?via=link`;
  const code = joinCodeOf(incoming);
  if (code === undefined) return "/";
  return `/join/${code}?via=link${RULES.test(incoming) ? "&show=rules" : ""}`;
}

/** The event code a join link holds, as a full https URL or as its path alone; nothing for anything else. */
function joinCodeOf(incoming: string): string | undefined {
  const fromUrl = incoming.startsWith("https://")
    ? parseJoinLink(incoming.replace(/[?#].*$/, ""))
    : null;
  const fromPath = fromUrl === null ? JOIN_PATH.exec(incoming)?.[1]?.toUpperCase() : undefined;
  return fromUrl ?? fromPath;
}
