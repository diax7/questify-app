import { EXPEDITION } from "@questify/shared";
import type { MetadataRoute } from "next";
import { SITE_ICONS } from "#src/lib/site-icons.ts";

/** `/manifest.webmanifest` (CP29): the name, colours and lantern of a bookmark. It offers no install: the app does that. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: EXPEDITION.name,
    short_name: EXPEDITION.name,
    start_url: "/",
    display: "browser",
    background_color: EXPEDITION.paper,
    theme_color: EXPEDITION.night,
    icons: [{ src: SITE_ICONS.bookmark, type: "image/png", sizes: "192x192" }],
  };
}
