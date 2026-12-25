import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { webConfig } from "#src/lib/config.ts";
import { hostKind } from "#src/lib/console-host.ts";
import { robotsFor } from "#src/lib/search-engines.ts";

/** Written while the server runs, like the sitemap: its settings are not known when the app is built. */
export const dynamic = "force-dynamic";

/** `/robots.txt` (CP29): written for each request, because the console may have a host of its own. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const config = webConfig();
  return robotsFor(hostKind((await headers()).get("host"), config), config.webOrigin);
}
