import { titled, type LayoutPage, type PublicPage } from "#e2e/pages/shape.ts";

/** An event's own public pages: they need its join code, so they are read once the run has made the event. */
export const EVENT_PUBLIC_PAGES: readonly LayoutPage[] = [
  {
    name: "event-public",
    path: (ids) => `/e/${ids.joinCode}`,
    ready: titled("visit.share"),
  },
  {
    name: "event-rules",
    path: (ids) => `/e/${ids.joinCode}/rules`,
    ready: titled("rules.title"),
  },
];

/** A signed code's shape (50 URL-safe characters): enough for the landing pages, which read nothing and verify nothing. */
const CODE_SHAPE = "A".repeat(50);

/** The pages anyone can open, read before the run signs in. */
export const PUBLIC_PAGES: readonly PublicPage[] = [
  { name: "first-page", path: "", ready: titled("visit.headline") },
  { name: "sign-in", path: "/sign-in", ready: titled("staff.signIn") },
  { name: "sign-up", path: "/sign-up", ready: titled("visit.createAccount") },
  { name: "forgot-password", path: "/forgot-password", ready: titled("staff.forgotTitle") },
  { name: "reset-password", path: "/reset-password", ready: titled("staff.newPasswordTitle") },
  { name: "email-change", path: "/email-change", ready: titled("emailChange.title") },
  { name: "email-change-stop", path: "/email-change/stop", ready: titled("emailStop.title") },
  { name: "account-back", path: "/account-back", ready: titled("visit.back.title") },
  { name: "contact", path: "/contact", ready: titled("contact.title") },
  { name: "public-help", path: "/help", ready: titled("faq.title") },
  { name: "delete-account", path: "/delete-account", ready: titled("visit.deleteTitle") },
  { name: "opt-out", path: "/opt-out", ready: titled("optOut.title") },
  // The run's documents have no published text yet.
  { name: "legal", path: "/legal/privacy_policy", ready: titled("visit.unpublished") },
  { name: "invite", path: "/invite", ready: titled("visit.inviteGone") },
  { name: "invitation", path: "/i", ready: titled("visit.invitationLink") },
  { name: "survey-results", path: "/r", ready: titled("surveyShared.title") },
  { name: "operator-invite", path: "/op", ready: titled("visit.operatorLink") },
  { name: "pair", path: "/pair", ready: titled("pair.landing.title") },
  // What a camera opens outside the app: a quest's code, a station's code and an NFC tag's code (only their shape is read).
  { name: "quest-code", path: `/q/${CODE_SHAPE}`, ready: titled("scan.title") },
  { name: "station-code", path: `/s/${CODE_SHAPE}`, ready: titled("screen.landing.title") },
  { name: "tag-code", path: `/t/${CODE_SHAPE}`, ready: titled("tag.landing.title") },
  { name: "event-not-found", path: "/e/NOSUCH", ready: titled("visit.noEvent") },
  { name: "page-not-found", path: "/no-such-page", ready: titled("visit.lost") },
];
