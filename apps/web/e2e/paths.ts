import { join } from "node:path";

/** Several runs can share a machine: `E2E_SLOT=1` moves every port, codes file and result folder of a run by one slot. */
export const SLOT = Number(process.env["E2E_SLOT"] ?? 0);
const SHIFT = SLOT * 10;
export const WEB_PORT = 3100 + SHIFT;
export const API_PORT = 4100 + SHIFT;
export const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;
export const API_ORIGIN = `http://127.0.0.1:${API_PORT}`;

/** Where the e2e API server writes the last sign-in code sent to each address. */
export const CODES_FILE = join(import.meta.dirname, "..", ".e2e", `codes-${SLOT}.json`);

/** The e2e API server's control port (test code only): it moves an event's status the way activation will (T-210). */
export const CONTROL_PORT = 4101 + SHIFT;

/**
 * The second server pair (T-810d): the same web build with the console on its own host, and its own e2e API with
 * `CONSOLE_ORIGIN` set, database, codes file and control port. Only `console-host.spec.ts` uses it; every other spec
 * runs on the one-host pair above, which is the app with no console host configured.
 */
export const SPLIT_WEB_PORT = 3102 + SHIFT;
export const SPLIT_API_PORT = 4102 + SHIFT;
export const SPLIT_CONTROL_PORT = 4103 + SHIFT;
export const SPLIT_WEB_ORIGIN = `http://localhost:${SPLIT_WEB_PORT}`;
export const SPLIT_CONSOLE_ORIGIN = `http://console.localhost:${SPLIT_WEB_PORT}`;
export const SPLIT_CODES_FILE = join(
  import.meta.dirname,
  "..",
  ".e2e",
  `codes-console-${SLOT}.json`,
);
