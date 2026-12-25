import { Pool, type PoolConfig } from "pg";
import { buildApp, type AppOptions } from "#src/app";
import { createBreachCheck } from "#src/auth/breached";
import { createEmailSender } from "#src/auth/email/from-config";
import { dummyVerify } from "#src/auth/password";
import { loadConfig, type AppConfig } from "#src/config";
import { guardPool } from "#src/db/connection";
import { mediaPoolOptions, poolOptions } from "#src/db/pool-options";
import { MemoryIdempotencyStore } from "#src/idempotency-store";
import { createMsegatSender } from "#src/players/sms";
import { createPushProviders } from "#src/push/providers";
import { createRankingRedis, createRankingStore, type RankingRedis } from "#src/ranking/store";
import {
  closeServer,
  createShutdown,
  REQUEST_PATIENCE_MS,
  SHUTDOWN_DEADLINE_MS,
  type ShutdownStep,
} from "#src/shutdown";
import type { ObjectStore } from "#src/storage/client";
import { createMediaStore } from "#src/storage/media-store";
import type { PoolName } from "#src/telemetry/attributes";
import { loadTelemetryConfig } from "#src/telemetry/config";
import { countLogEvent } from "#src/telemetry/logs";
import { instrumentEmail, instrumentPush, instrumentSms } from "#src/telemetry/outbound";
import { watchPool } from "#src/telemetry/pool";
import { startTelemetry } from "#src/telemetry/sdk";

const LIFECYCLE_INTERVAL_MS = 30_000;
/** The community tick (ADR-222): settles each goal and pays due rewards every 5 s. */
const COMMUNITY_INTERVAL_MS = 5000;
const RANKING_REPAIR_INTERVAL_MS = 2000;
/** The invitation tick (ADR-333): starts, sends rounds of 5 for up to 3 s, settles every 10 minutes. */
const INVITATION_INTERVAL_MS = 5000;
/** The rank push tick (ADR-362): each live event's top ten is diffed every 10 s, so a push is at most a tick late. */
const RANK_PUSH_INTERVAL_MS = 10_000;
/** The organizer alert worker (ADR-362): settles the outbox every minute; no transport, so nothing is sent. */
const ORGANIZER_ALERT_INTERVAL_MS = 60_000;
/** The team alert worker (T-701b): due owner email changes every minute; the digest itself at most every 10 minutes. */
const TEAM_ALERT_INTERVAL_MS = 60_000;
/** The media worker (T-301b): sweeps unused uploads, purges what is due and deletes queued keys every 30 s. */
const MEDIA_INTERVAL_MS = 30_000;
/** A ranking write or read that Redis cannot answer this fast falls back to PostgreSQL (ADR-118). */
const REDIS_COMMAND_TIMEOUT_MS = 250;
const REDIS_CONNECT_TIMEOUT_MS = 2000;

/**
 * The Redis client for rankings: commands fail at once while it is disconnected (no offline queue), so callers fall
 * back to PostgreSQL instead of waiting; it keeps reconnecting in the background.
 */
function createRedis(url: string, log: (fields: Record<string, string>) => void): RankingRedis {
  const client: RankingRedis = createRankingRedis({
    url,
    disableOfflineQueue: true,
    commandOptions: { timeout: REDIS_COMMAND_TIMEOUT_MS },
    socket: {
      connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
      reconnectStrategy: (retries) => Math.min(200 * (retries + 1), 5000),
    },
  });
  client.on("error", (error: unknown) => {
    log({ event: "redis.error", reason: error instanceof Error ? error.name : "unknown" });
  });
  return client;
}

/** Rankings need Redis to keep every key: an evicting policy could drop a set while its "built" mark stays. */
async function checkEviction(client: RankingRedis, log: (fields: Record<string, string>) => void) {
  try {
    const policy = (await client.configGet("maxmemory-policy"))["maxmemory-policy"];
    if (policy !== "noeviction") {
      log({ event: "redis.eviction_policy", policy: policy ?? "unknown" });
    }
  } catch {
    log({ event: "redis.eviction_policy", policy: "unreadable" });
  }
}

/** The push worker's own pool (ADR-345 (1)): a large fan-out never takes the API's connections. */
const PUSH_POOL_SIZE = 3;

/**
 * The Msegat senders, each counted by outcome (T-018). Invitations go only from the registered promotional sender
 * (FR-1112); loadConfig refused it equal to the service one.
 */
function createSmsSenders(config: AppConfig): Pick<AppOptions, "smsSender" | "promoSmsSender"> {
  const { msegat, msegatPromoSender } = config;
  if (msegat === undefined) return {};
  const service = { smsSender: instrumentSms(createMsegatSender(msegat), "msegat") };
  if (msegatPromoSender === undefined) return service;
  return {
    ...service,
    promoSmsSender: instrumentSms(
      createMsegatSender({ ...msegat, sender: msegatPromoSender }),
      "msegat_promo",
    ),
  };
}

/** A line on standard error for Redis and connection problems, which happen before and outside any request. */
const warn = (fields: Record<string, string>) => {
  countLogEvent(fields["event"], "warn");
  process.stderr.write(`${JSON.stringify(fields)}\n`);
};

type OpenPool = Readonly<{ pool: Pool; stop: ShutdownStep }>;

/** A pool that outlives lost connections (`guardPool`), reports its size, and knows how to stop. */
function openPool(name: PoolName, options: PoolConfig): OpenPool {
  const pool = guardPool(new Pool(options), (code) =>
    warn({ event: "database.connection_lost", pool: name, code }),
  );
  const unwatch = watchPool(name, pool);
  const run = async () => {
    unwatch();
    await pool.end();
  };
  return { pool, stop: { name: `${name}_pool`, run } };
}

type Media = OpenPool & Readonly<{ store: ObjectStore }>;

/**
 * The media database's pool and store (T-814, ADR-839), when the three MEDIA_* settings exist. The pool connects
 * lazily, so the API starts while the media database is down: uploads answer 503 and links load nothing.
 */
function createMedia(
  config: AppConfig,
  log: (fields: Record<string, unknown>) => void,
): Media | undefined {
  if (config.s3Ignored) warn({ event: "storage.s3_ignored" });
  if (config.storage === undefined) return undefined;
  const opened = openPool("media", mediaPoolOptions(config.storage.databaseUrl));
  const store = createMediaStore(opened.pool, {
    origin: config.storage.origin,
    secret: config.storage.urlSecret,
    log,
  });
  return { ...opened, store };
}

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  // First: the context storage and the providers must exist before anything records or logs (T-018).
  const telemetryConfig = loadTelemetryConfig(process.env, {
    nodeEnv: config.nodeEnv,
    release: config.releaseSha,
  });
  const telemetry = startTelemetry(telemetryConfig);
  const api = openPool("api", poolOptions(config));
  const push = openPool("push", { ...poolOptions(config), max: PUSH_POOL_SIZE });
  const media = createMedia(config, (fields) => app.log.warn(fields));
  const redis = config.redisUrl === undefined ? undefined : createRedis(config.redisUrl, warn);
  if (redis !== undefined) {
    // Not awaited: the API starts without Redis and serves rankings from PostgreSQL until it connects.
    redis
      .connect()
      .then(() => checkEviction(redis, warn))
      .catch(() => warn({ event: "redis.connect_failed" }));
  }
  // One instance for now, so remembering replies in memory is enough: the points doors also carry database keys (T-105),
  // but other idempotent routes do not. Before a second instance or rolling deploys with retries, see Q-762.
  const app = buildApp({
    config,
    idempotencyStore: new MemoryIdempotencyStore(),
    pool: api.pool,
    emailSender: createEmailSender(config.auth, {
      wrap: instrumentEmail,
      onFailover: (from, to) => {
        app.log.warn({ event: "staff.email_failover", from, to });
      },
    }),
    breachCheck: createBreachCheck(),
    ...createSmsSenders(config),
    lifecycleIntervalMs: LIFECYCLE_INTERVAL_MS,
    ...(redis === undefined ? {} : { rankingStore: createRankingStore(redis) }),
    rankingRepairIntervalMs: RANKING_REPAIR_INTERVAL_MS,
    communityIntervalMs: COMMUNITY_INTERVAL_MS,
    souvenirIntervalMs: 5000,
    invitationIntervalMs: INVITATION_INTERVAL_MS,
    rankPushIntervalMs: RANK_PUSH_INTERVAL_MS,
    ...(media === undefined
      ? {}
      : {
          storage: media.store,
          mediaIntervalMs: MEDIA_INTERVAL_MS,
          mediaPool: telemetryConfig.exporter === "off" ? undefined : media.pool,
        }),
    organizerAlerts: { intervalMs: ORGANIZER_ALERT_INTERVAL_MS },
    teamAlertIntervalMs: TEAM_ALERT_INTERVAL_MS,
    // Built here so a key that cannot sign stops the start; their log lines run later, once `app` exists.
    push: {
      pool: push.pool,
      providers: createPushProviders(config.push, (level, fields) => app.log[level](fields)).map(
        instrumentPush,
      ),
    },
  });
  // Make the dummy password hash now, so the first sign-in with an unknown email is not slower than later ones.
  await dummyVerify("warm-up");

  const cut = () => app.log.warn({ event: "server.requests_cut" });
  const stop = createShutdown({
    steps: [
      { name: "server", run: () => closeServer(app, REQUEST_PATIENCE_MS, cut) },
      api.stop,
      push.stop,
      ...(media === undefined ? [] : [media.stop]),
      { name: "redis", run: async () => (redis?.isOpen === true ? redis.close() : undefined) },
      { name: "telemetry", run: () => telemetry.shutdown() },
    ],
    deadlineMs: SHUTDOWN_DEADLINE_MS,
    log: (level, fields) => app.log[level](fields),
    exit: (code) => process.exit(code),
  });
  process.once("SIGTERM", () => void stop("SIGTERM"));
  process.once("SIGINT", () => void stop("SIGINT"));

  await app.listen({ host: config.host, port: config.port });
}

main().catch((error: unknown) => {
  process.stderr.write(
    `Could not start the API: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
