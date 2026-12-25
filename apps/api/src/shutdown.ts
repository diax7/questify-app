import type { FastifyInstance } from "fastify";

/**
 * How long the whole shutdown may take. Docker, and hosts built on it, end a container 10 seconds after SIGTERM without
 * another word; stopping a second earlier leaves a log line that says which step was still running (ADR-846).
 */
export const SHUTDOWN_DEADLINE_MS = 9000;

/**
 * How long a request that is still running may take to finish: as long as its slowest statement (`pool-options.ts`).
 * What is left after that is a caller who stopped sending, and the later steps still need their turn.
 */
export const REQUEST_PATIENCE_MS = 5000;

export type ShutdownStep = Readonly<{ name: string; run: () => Promise<unknown> }>;

export type ShutdownOptions = Readonly<{
  /** Run in this order, one after another. A step that fails never keeps the later ones from running. */
  steps: readonly ShutdownStep[];
  deadlineMs: number;
  log: (level: "info" | "error", fields: Readonly<Record<string, unknown>>) => void;
  exit: (code: number) => void;
}>;

/**
 * Makes every answer sent once the server began to close the last one on its connection. Without it the connection of a
 * request that was still running is kept for a next one, and the close waits for it: two minutes, the keep-alive time.
 */
export function endConnectionsOnClose(app: FastifyInstance): void {
  let closing = false;
  app.addHook("preClose", async () => {
    closing = true;
  });
  app.addHook("onSend", async (_request, reply, payload) => {
    if (closing) {
      reply.header("connection", "close");
    }
    return payload;
  });
}

/**
 * Stops listening, waits for the requests still running and then for the server's own `onClose` work (the ticks, the
 * emails sent after an answer). Requests that have not finished after `patienceMs` are cut off, and `cut` is told.
 */
export async function closeServer(
  app: Pick<FastifyInstance, "close" | "server">,
  patienceMs: number,
  cut: () => void,
): Promise<void> {
  const patience = setTimeout(() => {
    cut();
    app.server.closeAllConnections();
  }, patienceMs);
  app.server.once("close", () => clearTimeout(patience));
  try {
    await app.close();
  } finally {
    clearTimeout(patience);
  }
}

/**
 * The orderly end of the process: 0 when every step finished, 1 when one failed or the deadline passed first. At the
 * deadline the requests still running are cut off; PostgreSQL rolls back what they had not committed.
 */
export function createShutdown(options: ShutdownOptions): (signal: string) => Promise<void> {
  const { steps, deadlineMs, log, exit } = options;
  return async (signal) => {
    log("info", { event: "server.stopping", signal });
    let running = "";
    let failed = false;
    const deadline = setTimeout(() => {
      log("error", { event: "server.stop_deadline", step: running });
      exit(1);
    }, deadlineMs);
    for (const step of steps) {
      running = step.name;
      try {
        await step.run();
      } catch (error) {
        failed = true;
        const reason = error instanceof Error ? error.name : "unknown";
        log("error", { event: "server.stop_failed", step: step.name, reason });
      }
    }
    clearTimeout(deadline);
    exit(failed ? 1 : 0);
  };
}
