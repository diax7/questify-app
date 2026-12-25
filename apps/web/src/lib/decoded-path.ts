/** An escape that is still in the path after it was decoded once (`%2e` out of `%252e`). */
const ESCAPE = /%[0-9a-f]{2}/iu;

/**
 * A `/v1` path as the API's router reads it: decoded once. Every rule of the forwarder reads this one value, so a rule
 * and the route that answers always speak of the same path. Undefined when it does not decode, or when an escape is
 * left after it did: no address of ours is written like that, and the forwarder answers it 400.
 */
export function decodedPath(pathname: string): string | undefined {
  try {
    const path = decodeURIComponent(pathname);
    return ESCAPE.test(path) ? undefined : path;
  } catch {
    return undefined;
  }
}
