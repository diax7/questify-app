import { createHash } from "node:crypto";
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { API_SECURITY_HEADERS, isBelowMinimum, type StoreLinks } from "@questify/shared";
import {
  contentHeld,
  eventSuspended,
  idempotencyKeyInvalid,
  notFound,
  playerInactive,
  reviewDemoLocked,
} from "#src/auth/http-errors";
import { connectionTroubleOf } from "#src/db/trouble";
import { HttpError } from "#src/http-error";
import type { IdempotencyStore } from "#src/idempotency-store";

declare module "fastify" {
  interface FastifyContextConfig {
    /** The route needs an Idempotency-Key header and replays the answer of an action that was done to a retry. */
    idempotent?: boolean;
  }
}

export type ConventionOptions = Readonly<{
  /** Lowest app version the server still supports. Older apps get 426. */
  minAppVersion: string;
  /** The app's store pages that the 426 names; without them it names none. */
  stores?: StoreLinks | undefined;
  idempotencyStore: IdempotencyStore;
}>;

type Claim = Readonly<{ scope: string; key: string }>;

/**
 * Statement errors a retry can fix: a lock or statement timeout, and a deadlock or serialization failure (Postgres
 * aborts one side of a rare crossed lock order, ADR-211), and CA503, a door whose own lock budget ran out (the XP table
 * save, T-709d).
 */
const DATABASE_BUSY = new Set(["55P03", "57014", "40P01", "40001", "CA503"]);

/**
 * The code of an error that is answered 503 busy with Retry-After, or undefined: a statement a retry can fix, no free
 * connection in time, or a connection that was lost (`connectionTroubleOf`, ADR-846).
 */
const busyCodeOf = (error: Error & { code?: string }): string | undefined =>
  error.code !== undefined && DATABASE_BUSY.has(error.code)
    ? error.code
    : connectionTroubleOf(error);

const QUOTED_SPAN = /"[^"]*"|'[^']*'/g;
const MASK = '"…"';

/**
 * An unexpected error as it is logged: its name, message, stack and the database's code and object names, never
 * Postgres's DETAIL or WHERE (they can carry a row's values, player input among them; rules.md hard rule 3). A data
 * exception (class 22, such as 22P02 `invalid input syntax for type uuid: "<value>"`) echoes the offending value in
 * quotes in its message, so the message and the stack's copy of it keep their text (22001 "value too long for type
 * character varying(10)" stays readable) with every quoted span masked.
 */
export function loggableError(error: Error): Record<string, unknown> {
  const fields = error as unknown as Readonly<Record<string, unknown>>;
  const code = typeof fields["code"] === "string" ? fields["code"] : "";
  const echoes = code.startsWith("22");
  const kept: Record<string, unknown> = {
    type: error.name,
    message: echoes ? error.message.replace(QUOTED_SPAN, MASK) : error.message,
    stack: echoes ? error.stack?.replace(QUOTED_SPAN, MASK) : error.stack,
  };
  for (const field of [
    "code",
    "constraint",
    "table",
    "schema",
    "column",
    "routine",
    "statusCode",
  ]) {
    if (fields[field] !== undefined) kept[field] = fields[field];
  }
  return kept;
}
/**
 * Visible ASCII; `sub:`, `quiz:`, `pass:`, `meet:` and `game:` are reserved for the database's own completion keys
 * (T-301, T-302, T-304b, T-303c, T-305), and `practice:` for a practice scan's undone door, which skips the first-N
 * bonus (T-313), and `desk:` for a desk sale's redemption (T-612).
 */
const KEY_FORMAT = /^(?!sub:|quiz:|pass:|meet:|game:|practice:|desk:)[\x21-\x7e]{1,255}$/;
const APP_VERSION = /^[0-9]+(\.[0-9]+){1,2}$/;

/** Whether a key has the shape every Idempotency-Key must have, for a route that reads its key itself. */
export const isIdempotencyKey = (key: string): boolean => KEY_FORMAT.test(key);

const headerValue = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * What a key promises to repeat: the method, the real path (not the route's pattern, so the same key on two quests'
 * `/v1/quests/:questId/complete` is two different requests) and the body. A raw body (a photo upload, T-301b) is
 * hashed as its bytes: as JSON a Buffer would become an array several times its size.
 */
const bodyHash = (request: FastifyRequest): string => {
  const hash = createHash("sha256").update(`${request.method} ${request.url.split("?")[0]}\n`);
  return (
    Buffer.isBuffer(request.body)
      ? hash.update("bytes:").update(request.body)
      : hash.update(JSON.stringify(request.body ?? null))
  ).digest("hex");
};

const principal = (request: FastifyRequest): string => request.principalId ?? "anonymous";

type Actor = Readonly<{
  actorKind: "staff" | "player" | "device" | "anonymous";
  actorId: string | null;
}>;

/** Who was refused, read from what the guard set on the request (staff ids carry no prefix to read it from). */
function actorOf(request: FastifyRequest): Actor {
  if (request.staff !== undefined) {
    return { actorKind: "staff", actorId: request.staff.account.id };
  }
  if (request.player !== undefined) {
    return { actorKind: "player", actorId: request.player.id };
  }
  if (request.device?.state === "paired") {
    return { actorKind: "device", actorId: request.device.id };
  }
  return { actorKind: "anonymous", actorId: null };
}

/**
 * One `authz.denied` line for a refused access (V16.3.2, ADR-703): every 403, and a 404 a central check marked as a
 * hidden refusal. The route's pattern, never the filled path or the query; the actor's pseudonymous id, never a
 * contact, body or header. The request id comes from the request's logger.
 */
function logDenied(request: FastifyRequest, error: HttpError): void {
  if (error.status !== 403 && !error.denied) {
    return;
  }
  request.log.warn({
    event: "authz.denied",
    method: request.method,
    route: request.routeOptions.url ?? "unmatched",
    status: error.status,
    code: error.envelope.code,
    ...(error.reason === undefined ? {} : { reason: error.reason }),
    ...actorOf(request),
  });
}

/**
 * The database walls no route answered first, one answer on any path: a suspension (migration 0114, ADR-406), and a
 * banned or erased player who can be paid nothing (migration 0120, ADR-430: a scan, an award, an approval, a handover
 * or a desk sale of such a player), and a quest Questify unpublished that its team tries to show again (migration
 * 0121, ADR-434), and the App Review demo's confinement (migration 0144, ADR-563): a join or assignment across its
 * border answers as an unknown event, and a change that would end, hide or limit its event is refused.
 */
const WALLS: ReadonlyMap<string | undefined, () => HttpError> = new Map([
  ["ES423", eventSuspended],
  ["PB423", playerInactive],
  ["HD423", contentHeld],
  ["RD404", notFound],
  ["RD409", reviewDemoLocked],
]);

/** What a request nobody can read is told: a body, a parameter or a path that is not valid. */
const INVALID_REQUEST = {
  code: "invalid_request",
  message: { ar: "راجع ما أدخلته وحاول مرة أخرى.", en: "Check what you entered and try again." },
  details: {},
} as const;

/**
 * The answer to a path the router refuses before it looks for a route (Fastify's `frameworkErrors`): one that does not
 * decode, or with a part longer than any id or name. No hook and no error handler runs for it, so the envelope's own
 * headers are set here. The path is repeated nowhere, in the answer or in a log line.
 */
export function refuseUnreadablePath(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  void reply
    .code(error.statusCode ?? 400)
    .headers({ ...API_SECURITY_HEADERS, "x-request-id": request.id })
    .send(INVALID_REQUEST);
}

/**
 * The one error answer of every route: our refusals as they are, a client error as `invalid_request`, a suspension's
 * database wall as 423, a busy database as 503, anything else as 500 (logged).
 */
function errorHandlerFor(app: FastifyInstance) {
  return async (
    error: Error & { statusCode?: number; code?: string },
    request: FastifyRequest,
    reply: FastifyReply,
  ) => {
    if (error instanceof HttpError) {
      logDenied(request, error);
      return reply.code(error.status).send(error.envelope);
    }
    if (error.statusCode !== undefined && error.statusCode >= 400 && error.statusCode < 500) {
      return reply.code(error.statusCode).send(INVALID_REQUEST);
    }
    const wall = WALLS.get(error.code);
    if (wall !== undefined) {
      const refusal = wall();
      return reply.code(refusal.status).send(refusal.envelope);
    }
    const busy = busyCodeOf(error);
    if (busy !== undefined) {
      app.log.warn({ event: "database.busy", code: busy });
      return reply
        .code(503)
        .header("retry-after", "2")
        .send({
          code: "busy",
          message: {
            ar: "الخدمة مشغولة. حاول بعد لحظات.",
            en: "The service is busy. Try again in a moment.",
          },
          details: {},
        });
    }
    app.log.error({ err: loggableError(error) }, "unexpected error");
    return reply.code(500).send({
      code: "internal_error",
      message: {
        ar: "حدث خطأ غير متوقع. حاول مرة أخرى.",
        en: "Something went wrong. Try again.",
      },
      details: {},
    });
  };
}

/**
 * Applies the rules in docs/API.md (Conventions) to every route: one error envelope, the security headers, a request
 * id, the app-version check, and idempotency keys on unsafe routes.
 */
export function registerConventions(app: FastifyInstance, options: ConventionOptions): void {
  const claims = new WeakMap<FastifyRequest, Claim>();
  const replays = new WeakSet<FastifyRequest>();

  // First of every `onSend`: it runs before any hook that can throw, and again on the 500 that such a throw becomes.
  app.addHook("onSend", async (_request, reply, payload) => {
    reply.headers(API_SECURITY_HEADERS);
    return payload;
  });

  app.addHook("onRequest", async (request, reply) => {
    reply.header("x-request-id", request.id);
    const version = headerValue(request.headers["x-app-version"]);
    if (version === undefined) {
      return;
    }
    if (!APP_VERSION.test(version)) {
      throw new HttpError(400, "invalid_app_version", {
        ar: "تعذّر إكمال الطلب. حدّث التطبيق وحاول مرة أخرى.",
        en: "That didn't go through. Update the app and try again.",
      });
    }
    if (isBelowMinimum(version, options.minAppVersion)) {
      throw new HttpError(
        426,
        "update_required",
        { ar: "حدّث التطبيق للمتابعة.", en: "Update the app to continue." },
        {
          minimumVersion: options.minAppVersion,
          stores: options.stores ?? { ios: null, android: null },
        },
      );
    }
  });

  app.addHook("preHandler", async (request, reply) => {
    if (request.routeOptions.config.idempotent !== true) {
      return;
    }
    const key = headerValue(request.headers["idempotency-key"]);
    if (key === undefined) {
      throw new HttpError(400, "idempotency_key_required", {
        ar: "تعذّر إكمال الطلب. حدّث الصفحة وحاول مرة أخرى.",
        en: "That didn't go through. Refresh the page and try again.",
      });
    }
    if (!isIdempotencyKey(key)) {
      throw idempotencyKeyInvalid();
    }
    const scope = principal(request);
    const result = await options.idempotencyStore.begin(scope, key, bodyHash(request));
    if (result.kind === "mismatch") {
      throw new HttpError(422, "idempotency_key_reused", {
        ar: "تعذّر إكمال الطلب. حدّث الصفحة وحاول مرة أخرى.",
        en: "That didn't go through. Refresh the page and try again.",
      });
    }
    if (result.kind === "in_progress") {
      throw new HttpError(409, "request_in_progress", {
        ar: "الطلب نفسه قيد التنفيذ. حاول بعد لحظات.",
        en: "The same request is still running. Try again in a moment.",
      });
    }
    if (result.kind === "replay") {
      replays.add(request);
      return reply
        .header("idempotent-replayed", "true")
        .header("content-type", result.contentType)
        .code(result.status)
        .send(result.payload);
    }
    claims.set(request, { scope, key });
  });

  app.addHook("onSend", async (request, reply, payload) => {
    const claim = claims.get(request);
    if (claim === undefined || replays.has(request)) {
      return payload;
    }
    claims.delete(request);
    // An empty answer (204) has no payload; it is remembered as empty so a retry replays it instead of running again.
    const body = payload === undefined || payload === null ? "" : payload;
    // A refusal did nothing, and its cause may be gone at the next try (a paused quest, a new version of the
    // guidelines, a photo that expired): the key is free again (ADR-848).
    if (reply.statusCode >= 400 || typeof body !== "string") {
      await options.idempotencyStore.abort(claim.scope, claim.key);
      return payload;
    }
    const contentType = String(reply.getHeader("content-type") ?? "application/json");
    await options.idempotencyStore.finish(
      claim.scope,
      claim.key,
      reply.statusCode,
      body,
      contentType,
    );
    return payload;
  });

  app.setErrorHandler(errorHandlerFor(app));

  app.setNotFoundHandler(async (_request, reply) =>
    reply.code(404).send({
      code: "not_found",
      message: { ar: "لم نجد ما تبحث عنه.", en: "We couldn't find that." },
      details: {},
    }),
  );
}
