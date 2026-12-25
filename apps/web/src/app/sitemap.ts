import type { MetadataRoute } from "next";
import { webConfig } from "#src/lib/config.ts";
import { fetchPublicEvents, forEveryone } from "#src/lib/public-events.ts";
import { hasSitemap, sitemapFor } from "#src/lib/search-engines.ts";

/** Written while the server runs: its settings and the events are not known when the app is built. */
export const dynamic = "force-dynamic";

const MOST_EVENTS = 1000;
const TEN_MINUTES = 600_000;

const events = forEveryone(
  () => fetchPublicEvents({ apiOrigin: webConfig().apiOrigin }, MOST_EVENTS),
  TEN_MINUTES,
);

/** `/sitemap.xml` (CP29): the public pages and the events that list themselves; without the events when they cannot be read. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { webOrigin } = webConfig();
  if (!hasSitemap(webOrigin)) {
    return [];
  }
  const listed = (await events()) ?? [];
  return sitemapFor(
    webOrigin,
    listed.map(({ joinCode }) => joinCode),
  );
}
