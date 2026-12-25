import type { AppConfig } from "#src/config";
import type { ObjectStore } from "#src/storage/client";
import { startApp } from "#test/support/auth-app";
import type { TestDatabase } from "#test/support/test-db";
import {
  inTurn,
  openPairing,
  playerCaller,
  staffCaller,
  type Caller,
} from "#test/expedition/client";
import { clockAt } from "#test/expedition/clock";
import { planDailyContent, playDaily } from "#test/expedition/daily";
import { writingHistory } from "#test/expedition/history";
import {
  seedPlayers,
  seedStaff,
  staffEmail,
  type PlayerName,
  type StaffName,
} from "#test/expedition/people";
import { seedOrganizers } from "#test/expedition/organizers";
import { fillProfiles, settleNoura } from "#test/expedition/profiles";
import {
  fillQueues,
  publishHelp,
  publishQuests,
  renameSpammer,
  visitTrail,
  writeToJeddah,
} from "#test/expedition/questify";
import { countGoals, deliverMessages } from "#test/expedition/rounds";
import { closePastEvents, writePastVisits } from "#test/expedition/past-events";
import { buildSideEvents, type SideEvents } from "#test/expedition/side-build";
import { runSideEvents } from "#test/expedition/side-events";
import { activateEvent, type Stage } from "#test/expedition/stage";
import { buildTrail, type Trail } from "#test/expedition/trail";
import { checkPhones, raiseFlags } from "#test/expedition/trail-flags";
import { runTrailNow } from "#test/expedition/trail-now";
import { writeTrailPast } from "#test/expedition/trail-past";

/** The app the seed calls runs in this process and answers nobody else; only its origin has to match its callers'. */
const ORIGIN = "https://seed.lantern.test";

/** The secrets of the server that will show this world: its printed codes, reward codes and links are made with them. */
export type WorldSecrets = Readonly<{
  auth: Pick<AppConfig["auth"], "secret" | "keyId">;
  qrSecret: string;
  rewardCodes: AppConfig["rewardCodes"];
}>;

/** Keeps the first call's answer for each name: one sign-in per person. */
function once<Name extends string>(make: (name: Name) => Promise<Caller>) {
  const kept = new Map<Name, Promise<Caller>>();
  return (name: Name): Promise<Caller> => {
    const known = kept.get(name) ?? make(name);
    kept.set(name, known);
    return known;
  };
}

/** The two features Questify ships switched off, so their quests and pages show too. */
async function switchOnFeatures(stage: Stage): Promise<void> {
  const admin = await stage.staffAs("admin");
  for (const feature of ["locationQuests", "invitationCampaigns"]) {
    await admin("PUT", `/v1/admin/switches/features/${feature}`, { enabled: true, message: null });
  }
}

/** What the seed made, for whoever wants to look at it afterwards. */
export type World = Readonly<{ trail: Trail; events: SideEvents }>;

/**
 * The demo world: one organizer's live event with everything around it, so every screen of the player app, the
 * organizer's dashboard and Questify's console shows real content. What a person can do now goes through the app's own
 * routes; what already happened is written with its own time, since the app dates everything "now". `storage` keeps the
 * pictures its team and its players upload.
 */
export async function seedWorld(
  db: TestDatabase,
  storage: ObjectStore,
  { auth, ...secrets }: Partial<WorldSecrets> = {},
): Promise<World> {
  const owner = inTurn(db.owner);
  const test = await startApp(
    db,
    false,
    { ...auth, dashboardOrigin: ORIGIN },
    { storage, ...secrets },
  );
  try {
    const clock = clockAt(new Date());
    const players = await seedPlayers(db.owner, clock);
    const stage: Stage = {
      owner,
      test,
      clock,
      players,
      staff: await seedStaff(db.owner),
      staffAs: once((name: StaffName) => staffCaller(test, staffEmail(name), ORIGIN)),
      playerAs: once((name: PlayerName) => playerCaller(test, owner, players[name])),
      openPairing: (kind) => openPairing(test, ORIGIN, kind),
    };
    await switchOnFeatures(stage);
    await planDailyContent(stage);
    await renameSpammer(stage);
    const organizers = await seedOrganizers(stage);
    const [trail, events] = await Promise.all([
      buildTrail(stage, organizers.owner),
      buildSideEvents(stage, organizers),
      publishQuests(stage),
      publishHelp(stage),
      checkPhones(stage),
    ]);
    const members = await writingHistory(owner, async () => {
      await writePastVisits(stage, events);
      return writeTrailPast(stage, trail);
    });
    await closePastEvents(stage, events);
    await Promise.all([
      activateEvent(stage, trail, "owner", ["bigScreen"]),
      runSideEvents(stage, events),
    ]);
    await Promise.all([
      runTrailNow(stage, trail, members),
      fillQueues(stage, trail, events),
      playDaily(stage),
    ]);
    await raiseFlags(stage, trail);
    await countGoals(owner);
    await deliverMessages(owner);
    await visitTrail(stage, trail);
    await fillProfiles(stage);
    await writeToJeddah(stage);
    await deliverMessages(owner);
    await settleNoura(stage);
    // Nobody stays signed in and no limit is used up: these sessions and calls were the seed's.
    for (const table of [
      "player_session",
      "staff_session",
      "staff_login_challenge",
      "auth_throttle",
    ]) {
      await owner.query(`DELETE FROM ${table}`);
    }
    return { trail, events };
  } finally {
    await test.close();
  }
}
