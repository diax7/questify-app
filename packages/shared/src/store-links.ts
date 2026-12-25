/** The app's pages in the two stores, null until it is published there. */
export type StoreLinks = Readonly<{ ios: string | null; android: string | null }>;

/** The settings that hold them, and the one host each may name. */
const STORE_HOSTS = { APP_STORE_URL: "apps.apple.com", PLAY_STORE_URL: "play.google.com" } as const;

/**
 * A store page from the settings, or undefined when it is not set. Anything else must be https on that store's own
 * host: a wrong value stops the start, so nobody is ever sent anywhere else.
 *
 * @throws Error naming the setting and the expected form.
 */
export function storeLink(
  env: Readonly<Record<string, string | undefined>>,
  name: keyof typeof STORE_HOSTS,
): string | undefined {
  const value = env[name];
  if (value === undefined || value.trim() === "") {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(
      `${name} "${value}" is not a URL. Use the app's store page, https://${STORE_HOSTS[name]}/...`,
    );
  }
  if (url.protocol !== "https:" || url.hostname !== STORE_HOSTS[name]) {
    throw new Error(`${name} must be an https link on ${STORE_HOSTS[name]}, not "${value}".`);
  }
  return url.toString();
}
