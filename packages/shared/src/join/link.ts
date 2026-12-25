/** The one public web origin's host: join links, printed QR codes and the store pages are built on it (ADR-838, Q-771). */
export const JOIN_LINK_HOST = "questify.nafes.com";

/**
 * The hosts whose `/{ar|en}/e/{code}` links are Questify join links: the QR and the invite link carry the same one, and
 * the event's rules stand under it as `/rules`. Links are built on `JOIN_LINK_HOST`; the `questify.sa` hosts are only
 * read, for links printed before ADR-838.
 */
export const JOIN_LINK_HOSTS: readonly string[] = [
  JOIN_LINK_HOST,
  "questify.sa",
  "www.questify.sa",
];

const CODE = /^[A-Za-z0-9]{4,12}$/;
const PATH = /^\/(?:ar|en)\/e\/([A-Za-z0-9]{4,12})(?:\/rules)?\/?$/;

/**
 * Reads an event's join code from what the scanner read or the person typed (FR-101, FR-102, FR-103): a join link on a
 * Questify host, or a bare code. Anything else is not a Questify join code, and the app says so.
 */
export function parseJoinLink(text: string, webOrigin?: string): string | null {
  const trimmed = text.trim();
  if (CODE.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  const official = officialHost(url);
  if (!official && !sameWebOrigin(url, webOrigin)) {
    return null;
  }
  return PATH.exec(url.pathname)?.[1]?.toUpperCase() ?? null;
}

/** The join link for a code, in the page's language (T-112 serves it; the join QR encodes it). */
export function joinLink(code: string, language: "ar" | "en"): string {
  return `https://${JOIN_LINK_HOST}/${language}/e/${code}`;
}

/**
 * The event as a calendar file, for whoever knows its code. It stands apart from the join links on purpose: a phone opens
 * those in the app, and this one has to reach the phone's calendar.
 */
export function calendarLink(code: string, language: "ar" | "en"): string {
  return `https://${JOIN_LINK_HOST}/${language}/calendar/${code}`;
}

function sameWebOrigin(url: URL, webOrigin: string | undefined) {
  // Only the web paste field passes its own origin. Never extend the scanner or deep-link allowlist.
  return (
    (url.protocol === "https:" || url.protocol === "http:") &&
    url.origin === webOrigin &&
    !url.username &&
    !url.password
  );
}

function officialHost(url: URL) {
  return url.protocol === "https:" && JOIN_LINK_HOSTS.includes(url.hostname);
}
