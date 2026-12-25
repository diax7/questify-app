/**
 * The pictures only the public site needs, made from the product's own by `scripts/site-pictures.mjs` and
 * `scripts/site-screens.mjs`.
 */
export const SITE_PICTURES = {
  "cover-campus": "/site/cover-campus.webp",
  "cover-expo": "/site/cover-expo.webp",
  "cover-festival": "/site/cover-festival.webp",
  "cover-garden": "/site/cover-garden.webp",
  "cover-mountain": "/site/cover-mountain.webp",
  "cover-seaside": "/site/cover-seaside.webp",
  "town-day": "/site/town-day.webp",
  "town-night": "/site/town-night.webp",
  "town-tall": "/site/town-tall.webp",
  "town-tall-night": "/site/town-tall-night.webp",
} as const;

/** The covers as a chat app takes them for a shared link. */
export const SHARED_COVERS = {
  "cover-campus": "/site/cover-campus.jpg",
  "cover-expo": "/site/cover-expo.jpg",
  "cover-festival": "/site/cover-festival.jpg",
  "cover-garden": "/site/cover-garden.jpg",
  "cover-mountain": "/site/cover-mountain.jpg",
  "cover-seaside": "/site/cover-seaside.jpg",
} as const;

/** Parts of the app's own screens: the gate of an event, the lit stop and the next one, and the prize that waits. */
export type AppScreen = "door" | "trail" | "prize";

export const APP_SCREENS = {
  ar: {
    door: "/site/app-door-ar.webp",
    trail: "/site/app-trail-ar.webp",
    prize: "/site/app-prize-ar.webp",
  },
  en: {
    door: "/site/app-door-en.webp",
    trail: "/site/app-trail-en.webp",
    prize: "/site/app-prize-en.webp",
  },
} as const satisfies Record<"ar" | "en", Record<AppScreen, string>>;

/** A quest as its organizer writes it, beside what a player sees of it. */
export const DASHBOARD_SCREEN = {
  ar: "/site/dashboard-ar.webp",
  en: "/site/dashboard-en.webp",
} as const;

/** What a chat app shows of a link to Questify itself. */
export const SHARED_SITE = {
  ar: "/site/share-ar.jpg",
  en: "/site/share-en.jpg",
} as const;
