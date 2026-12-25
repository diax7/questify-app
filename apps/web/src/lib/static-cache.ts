/**
 * How long a browser may keep the files of `public/`. Next sends them with `max-age=0`, so every page view asked for
 * each picture again (a 304 when unchanged; measured on staging, T-813 part 2). The decoder carries its version in its
 * name, so it never changes under that name; the art and icons keep their names, so they are kept a day and shown stale
 * for a week while the browser checks them. A picture that changes gets a new name.
 */
const ART = "public, max-age=86400, stale-while-revalidate=604800";
const VERSIONED = "public, max-age=31536000, immutable";

export type StaticRule = Readonly<{
  source: string;
  headers: ReadonlyArray<Readonly<{ key: string; value: string }>>;
}>;

/**
 * The player build's hashed files: the same for everybody, so any page may read them. The dashboard's phone shows the
 * app without an origin of its own (`playPreviewPolicy`), and a browser gives such a page no font and no cut-out icon
 * unless the file says so.
 */
const PLAYER_FILE = [
  { key: "Cache-Control", value: VERSIONED },
  { key: "Access-Control-Allow-Origin", value: "*" },
];

/**
 * The player build's scripts as `scripts/build-play.mjs` packed them, for every browser that takes Brotli: 752 KB instead
 * of the 993 that the server's own gzip makes of the same script. Any other browser gets that one, as before.
 */
export const PACKED_SCRIPTS = {
  source: "/play/_expo/static/js/web/:file([^/]+\\.js)",
  has: [{ type: "header", key: "accept-encoding", value: ".*\\bbr\\b.*" }],
  destination: "/play/_expo/static/js/web/:file.br",
  headers: [
    { key: "Content-Encoding", value: "br" },
    { key: "Content-Type", value: "application/javascript; charset=UTF-8" },
    { key: "Vary", value: "Accept-Encoding" },
  ],
} as const;

export const STATIC_FILE_RULES: readonly StaticRule[] = [
  { source: "/zxing/:file*", headers: [{ key: "Cache-Control", value: VERSIONED }] },
  // The player web build (T-803 P3): Metro names its scripts, pictures and fonts by content hash, so they never change
  // under a name. `index.html` is not here: it is served at `/play` by the proxy's `no-store` page headers.
  { source: "/play/_expo/:file*", headers: PLAYER_FILE },
  { source: "/play/assets/:file*", headers: PLAYER_FILE },
  {
    // Only a file name with an extension of the shipped art: the bare folder is not matched.
    source: "/:folder(art|brand|site)/:file.:ext(webp|png|jpg)",
    headers: [{ key: "Cache-Control", value: ART }],
  },
  {
    source: "/fonts/license-:face(dm|fraunces|nk|ns).txt",
    headers: [{ key: "Cache-Control", value: ART }],
  },
  { source: "/favicon.ico", headers: [{ key: "Cache-Control", value: ART }] },
];
