import { webConfig } from "#src/lib/config.ts";
import { hostKind } from "#src/lib/console-host.ts";
import { decodedPath } from "#src/lib/decoded-path.ts";
import { forward } from "#src/lib/forward.ts";
import { forwardBodyBytes, forwardTimeoutMs } from "#src/lib/forward-timeout.ts";

export const dynamic = "force-dynamic";

/**
 * Every `/v1` call from the browser goes to the API through here (T-011 plan, same-origin forwarder). Every method is
 * exported, OPTIONS included, and the route is an optional catch-all so a bare `/v1` reaches it too: Next answers
 * neither on its own, and its answers carry none of the API's security headers.
 */
function handle(request: Request): Promise<Response> {
  const config = webConfig();
  // The time and size limits read the same decoded path as the forwarder's rules; one that cannot be read is refused there.
  const path = decodedPath(new URL(request.url).pathname) ?? "";
  return forward(request, {
    apiOrigin: config.apiOrigin,
    webOrigin: config.webOrigin,
    playerSession: config.playerWebSession,
    // Once the console has its own host (T-810d), the public host never passes a console call on.
    refuseConsoleApi:
      config.consoleOrigin !== undefined &&
      hostKind(request.headers.get("host"), config) === "public",
    timeoutMs: forwardTimeoutMs(path),
    maxBodyBytes: forwardBodyBytes(path),
    // One JSON line on the server log (stderr), like the API's own log lines.
    log: (fields) => void process.stderr.write(`${JSON.stringify(fields)}\n`),
  });
}

export {
  handle as DELETE,
  handle as GET,
  handle as OPTIONS,
  handle as PATCH,
  handle as POST,
  handle as PUT,
};
