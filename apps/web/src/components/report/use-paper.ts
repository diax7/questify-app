"use client";

import { reportSchema, type Language, type SouvenirList } from "@questify/shared";
import { allOf, type Needed } from "#src/components/organizer/Awaited.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import {
  FIGURES_EVERY_MS,
  readActivity,
  readEconomy,
  readParticipation,
  readQuestFigures,
  readSponsors,
} from "#src/lib/analytics-reads.ts";
import { questsDoneOf } from "#src/lib/control-room.ts";
import { prizeSettingsOf, resultsOf } from "#src/lib/prizes.ts";
import { questItemsCollectedOf } from "#src/lib/quest-items.ts";
import type { Sources } from "#src/lib/report-sheet.ts";
import { readShelf } from "#src/lib/reward-shelf.ts";
import { readQuestList } from "#src/lib/room.ts";
import { readSouvenirs, SOUVENIRS } from "#src/lib/souvenir-form.ts";
import { useConsoleRead, type ConsoleRead } from "#src/lib/use-console-read.ts";

const reportOf = (body: unknown) => reportSchema.safeParse(body).data;

type Read<Value> = Readonly<{ state: ConsoleRead<Value>; reload: () => unknown }>;
type Reads<Values> = Readonly<{ [Key in keyof Values]: Read<Values[Key]> }>;

/** Several answers as one: all of them, or none while one is missing. */
function together<Values extends object>(
  reads: Reads<Values>,
): Readonly<{ read: Needed; values: Values | null }> {
  const entries = Object.entries(reads) as [string, Read<unknown>][];
  const known = entries.flatMap(([key, { state }]) =>
    state.kind === "ready" ? [[key, state.value] as const] : [],
  );
  return {
    read: allOf(...entries.map(([, one]) => one)),
    values: known.length === entries.length ? (Object.fromEntries(known) as Values) : null,
  };
}

const NO_SOUVENIRS: SouvenirList = { rules: [], due: 0, failed: 0, scanning: 0, archived: false };

/**
 * Questify's support sees an event without its souvenirs: the server knows no such list for them. Only that answer means
 * that there are none to show; one that did not come is missing like any other.
 */
const orNone = ({ state, reload }: Read<SouvenirList>): Read<SouvenirList> => ({
  state:
    state.kind === "failed" && state.gone === true
      ? { kind: "ready", value: NO_SOUVENIRS, at: new Date(), late: false }
      : state,
  reload,
});

/** Everything the paper is made of. It is there as a whole or not at all: a sheet without its sponsors is not one. */
export const sourcesOf = (reads: Reads<Sources>) =>
  together<Sources>({ ...reads, souvenirs: orNone(reads.souvenirs) });

export function useSources(api: string) {
  return sourcesOf({
    report: useConsoleRead(`${api}/report`, reportOf, FIGURES_EVERY_MS),
    activity: useConsoleRead(`${api}/analytics/activity`, readActivity, FIGURES_EVERY_MS),
    participation: useConsoleRead(
      `${api}/analytics/participation`,
      readParticipation,
      FIGURES_EVERY_MS,
    ),
    quests: useConsoleRead(`${api}/analytics/quests`, readQuestFigures, FIGURES_EVERY_MS),
    done: useConsoleRead(`${api}/control`, questsDoneOf, FIGURES_EVERY_MS),
    economy: useConsoleRead(`${api}/analytics/economy`, readEconomy, FIGURES_EVERY_MS),
    list: useConsoleRead(`${api}/quests`, readQuestList),
    shelf: useConsoleRead(`${api}/rewards`, readShelf),
    sponsors: useConsoleRead(`${api}/sponsors`, readSponsors),
    souvenirs: useConsoleRead(`${api}${SOUVENIRS}`, readSouvenirs, FIGURES_EVERY_MS),
    prizes: useConsoleRead(`${api}/rank-prizes`, prizeSettingsOf),
    results: useConsoleRead(`${api}/results`, resultsOf, FIGURES_EVERY_MS),
    items: useConsoleRead(`${api}/quest-items`, questItemsCollectedOf, FIGURES_EVERY_MS),
  });
}

/** How long the paper waits for a picture that is still on its way. */
const PICTURE_MS = 3_000;

function arrived(image: HTMLImageElement): Promise<void> {
  // One that is further down than the window has not been asked for yet.
  image.loading = "eager";
  return image.decode();
}

/** Paper shows only what has arrived, so its pictures are waited for; one that does not come is left out. */
const picturesArrived = (): Promise<unknown> =>
  Promise.race([
    Promise.allSettled(
      [...document.querySelectorAll<HTMLImageElement>("article img")].map(arrived),
    ),
    new Promise((done) => setTimeout(done, PICTURE_MS)),
  ]);

/**
 * Writes the audit entry of printing the report, then opens the print dialog. A refused or failed entry prints nothing:
 * a report that leaves the system leaves a record (FR-1206).
 */
export function usePrint(language: Language, api: string) {
  const t = useTranslator(language);
  const { busy, send } = useChange(language, api, () => t("report.printFailed"));
  const print = async () => {
    if ((await send({ method: "POST", path: "/report" })) !== null) {
      await picturesArrived();
      window.print();
    }
  };
  return { busy, print };
}
