/** A question about one event by its code, as the web server asks it for a visitor. */
export type EventRequest = Readonly<{
  apiOrigin: string;
  code: string;
  /** The browser's chain as the edge sent it, so the API counts a wrong code against the visitor, not this server. */
  forwardedFor: string | null;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}>;

const CODE = /^[A-Za-z0-9]{4,12}$/;

/** Whether an event could have this code: a malformed one asks nothing. */
export const isEventCode = (code: string): boolean => CODE.test(code);

/** An event's address at the public door. */
export const eventDoor = (code: string): string => `/v1/public/events/${encodeURIComponent(code)}`;

/** Asks the public door, server to server and never cached. It throws when no answer comes in time. */
export function askDoor(request: EventRequest, path: string): Promise<Response> {
  const { apiOrigin, forwardedFor, timeoutMs = 5000, fetchImpl = fetch } = request;
  const headers = new Headers();
  if (forwardedFor !== null) headers.set("x-forwarded-for", forwardedFor);
  return fetchImpl(`${apiOrigin}${path}`, {
    headers,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
}
