import { once } from "node:events";
import { Agent, get, type IncomingMessage } from "node:http";
import { connect, type AddressInfo } from "node:net";
import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeServer,
  createShutdown,
  endConnectionsOnClose,
  REQUEST_PATIENCE_MS,
  SHUTDOWN_DEADLINE_MS,
  type ShutdownStep,
} from "#src/shutdown";

const never = () => new Promise<never>(() => undefined);

function harness(steps: readonly ShutdownStep[]) {
  const exits: number[] = [];
  const lines: unknown[] = [];
  const stop = createShutdown({
    steps,
    deadlineMs: SHUTDOWN_DEADLINE_MS,
    log: (level, fields) => lines.push({ level, ...fields }),
    exit: (code) => exits.push(code),
  });
  return { stop, exits, lines };
}

describe("createShutdown (ADR-846)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("leaves before the 10 seconds after which the host kills the container", () => {
    expect(SHUTDOWN_DEADLINE_MS).toBeLessThan(10_000);
  });

  it("runs the steps in order, one after another, and ends with 0", async () => {
    const order: string[] = [];
    const step = (name: string): ShutdownStep => ({
      name,
      run: async () => {
        order.push(`${name} starts`);
        await Promise.resolve();
        order.push(`${name} ends`);
      },
    });
    const { stop, exits, lines } = harness([step("server"), step("api_pool")]);
    await stop("SIGTERM");
    expect(order).toEqual(["server starts", "server ends", "api_pool starts", "api_pool ends"]);
    expect(exits).toEqual([0]);
    expect(lines).toEqual([{ level: "info", event: "server.stopping", signal: "SIGTERM" }]);
    // The deadline is off: nothing may end the process a second time.
    await vi.advanceTimersByTimeAsync(SHUTDOWN_DEADLINE_MS);
    expect(exits).toEqual([0]);
  });

  it("ends with 1 at the deadline when a step never finishes, and names the step", async () => {
    const { stop, exits, lines } = harness([
      { name: "server", run: never },
      { name: "api_pool", run: async () => undefined },
    ]);
    void stop("SIGTERM");
    await vi.advanceTimersByTimeAsync(SHUTDOWN_DEADLINE_MS - 1);
    expect(exits).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(exits).toEqual([1]);
    expect(lines).toContainEqual({ level: "error", event: "server.stop_deadline", step: "server" });
  });

  it("still runs the later steps when one fails, and ends with 1", async () => {
    const ended: string[] = [];
    const { stop, exits, lines } = harness([
      { name: "server", run: () => Promise.reject(new RangeError("secret detail")) },
      { name: "api_pool", run: async () => ended.push("api_pool") },
    ]);
    await stop("SIGINT");
    expect(ended).toEqual(["api_pool"]);
    expect(exits).toEqual([1]);
    expect(lines).toContainEqual({
      level: "error",
      event: "server.stop_failed",
      step: "server",
      reason: "RangeError",
    });
    expect(JSON.stringify(lines)).not.toContain("secret detail");
  });
});

type Gate = { opened: Promise<void>; open: () => void };

/** A promise and the call that settles it. */
function gate(): Gate {
  const made = {} as Gate;
  made.opened = new Promise<void>((resolve) => {
    made.open = resolve;
  });
  return made;
}

/**
 * A listening server whose `/held` answers once `finish` opens; `entered` opens when a request is inside, `closing`
 * once the server has begun to close.
 */
async function heldServer() {
  const app: FastifyInstance = Fastify();
  endConnectionsOnClose(app);
  const [entered, finish, closing] = [gate(), gate(), gate()];
  app.addHook("preClose", async () => closing.open());
  app.get("/held", async () => {
    entered.open();
    await finish.opened;
    return { ok: true };
  });
  app.post("/body", async () => ({ ok: true }));
  await app.listen({ host: "127.0.0.1", port: 0 });
  const { port } = app.server.address() as AddressInfo;
  return { app, port, entered, finish, closing };
}

/** Asks `/held` over a connection the caller would like to keep. */
function askHeld(port: number, agent: Agent): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    get({ host: "127.0.0.1", port, path: "/held", agent }, (answer) => {
      answer.resume();
      resolve(answer);
    }).on("error", reject);
  });
}

describe("closing the server (ADR-846)", () => {
  it("waits for a running request, and its kept-alive connection ends with the answer", async () => {
    const { app, port, entered, finish, closing } = await heldServer();
    const agent = new Agent({ keepAlive: true });
    const answered = askHeld(port, agent);
    await entered.opened;
    const cut = vi.fn<() => void>();
    const closed = closeServer(app, REQUEST_PATIENCE_MS, cut);
    await closing.opened;
    finish.open();
    const answer = await answered;
    expect(answer.statusCode).toBe(200);
    expect(answer.headers.connection).toBe("close");
    // Without that header this waits for the keep-alive time, 72 s here, or is cut.
    await closed;
    expect(cut).not.toHaveBeenCalled();
    agent.destroy();
  });

  it("keeps connections open as long as the server is not closing", async () => {
    const { app, port, finish } = await heldServer();
    finish.open();
    const agent = new Agent({ keepAlive: true });
    const answer = await askHeld(port, agent);
    expect(answer.headers.connection).toBe("keep-alive");
    agent.destroy();
    await app.close();
  });

  it("cuts off a caller that stopped sending, and says so", async () => {
    const { app, port } = await heldServer();
    const socket = connect(port, "127.0.0.1").on("error", () => undefined);
    socket.write("POST /body HTTP/1.1\r\nhost: x\r\ncontent-length: 100\r\n\r\n{");
    await once(app.server, "request");
    const cut = vi.fn<() => void>();
    await closeServer(app, 100, cut);
    expect(cut).toHaveBeenCalledTimes(1);
    socket.destroy();
  });

  it("says nothing was cut when only the server's own work after closing takes long", async () => {
    const slow = Fastify();
    slow.addHook("onClose", () => new Promise<void>((resolve) => void setTimeout(resolve, 150)));
    await slow.listen({ host: "127.0.0.1", port: 0 });
    const cut = vi.fn<() => void>();
    await closeServer(slow, 50, cut);
    expect(cut).not.toHaveBeenCalled();
  });

  it("leaves the later steps some of the time", () => {
    expect(REQUEST_PATIENCE_MS).toBeLessThan(SHUTDOWN_DEADLINE_MS);
  });
});
