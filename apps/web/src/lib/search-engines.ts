import { JOIN_LINK_HOST, LEGAL_DOCUMENT_IDS, joinLink } from "@questify/shared";
import type { MetadataRoute } from "next";
import type { HostKind } from "#src/lib/console-host.ts";
import { addressesOf } from "#src/lib/page-metadata.ts";

/*
 * Which pages a search engine may list (CP29). Every folder of `app/[lang]` is named in one of the lists below; a page
 * that is in none fails a test, so a new one is never listed by accident.
 */

/** The pages anyone may find, by what follows the language. */
export const LISTED_PAGES: readonly string[] = [
  "",
  "/help",
  "/contact",
  "/delete-account",
  ...LEGAL_DOCUMENT_IDS.map((id) => `/legal/${id}`),
];

/** Pages that may be found but have nothing of their own to tell: they are not in the sitemap. */
export const FOUND_PAGES: readonly string[] = ["/sign-in", "/sign-up"];

/** Pages of a person, of a team, or of whoever holds their link. */
export const CLOSED_PAGES: readonly string[] = [
  "/account",
  "/account-back",
  "/console",
  "/email-change",
  "/forgot-password",
  // The first page of a guest: its own address is the first page's.
  "/welcome",
  "/i",
  "/invite",
  "/kiosk",
  "/op",
  "/opt-out",
  "/organizers",
  "/pair",
  "/r",
  "/reset-password",
  "/screen",
  "/station",
  // What a code leads to: always with the code behind it, and "/s" alone would hide the sign-in page too.
  "/calendar/",
  "/q/",
  "/s/",
  "/t/",
];

/** The one site that is listed. A test copy, with its invented events, stays out of every search engine. */
const isListed = (host: HostKind, webOrigin: string): boolean =>
  host === "public" && new URL(webOrigin).host === JOIN_LINK_HOST;

/** What `/robots.txt` says on this host. */
export function robotsFor(host: HostKind, webOrigin: string): MetadataRoute.Robots {
  if (!isListed(host, webOrigin)) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      // An event's pictures come through the API's one public door, and a shared link shows them.
      allow: ["/", "/v1/public/"],
      disallow: [
        ...CLOSED_PAGES.flatMap((path) => Object.values(addressesOf("", path))),
        "/play",
        "/v1/",
      ],
    },
    sitemap: `${webOrigin}/sitemap.xml`,
  };
}

/**
 * The pages of `/sitemap.xml`, each in both languages. `codes` are the events of the public list and never others: the
 * code of an unlisted or a private event is its secret (FR-105).
 */
export function sitemapFor(webOrigin: string, codes: readonly string[]): MetadataRoute.Sitemap {
  const pages = LISTED_PAGES.map((path) => addressesOf(webOrigin, path));
  const events = codes.map((code) => ({ ar: joinLink(code, "ar"), en: joinLink(code, "en") }));
  return [...pages, ...events].flatMap((languages) =>
    Object.values(languages).map((url) => ({ url, alternates: { languages } })),
  );
}

/** Whether this site's pages are listed at all; when not, nothing has to be read for its sitemap. */
export const hasSitemap = (webOrigin: string): boolean => isListed("public", webOrigin);
