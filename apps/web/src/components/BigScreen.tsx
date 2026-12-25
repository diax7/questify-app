"use client";

import type { Language } from "@questify/shared";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DevicePairing, type PairedDevice } from "#src/components/DevicePairing.tsx";
import { ShutStage } from "#src/components/DeviceStage.tsx";
import { useReveal } from "#src/components/FinaleScene.tsx";
import {
  SceneBody,
  footOf,
  titleKeyOf,
  type SceneMemory,
  type SceneProps,
} from "#src/components/SceneBody.tsx";
import type { TownLook } from "#src/components/TownBackdrop.tsx";
import {
  CodePlate,
  PausedLine,
  Ready,
  Reconnecting,
  Saying,
  StageHead,
  VenueStage,
  scriptOf,
  sized,
} from "#src/components/VenueStage.tsx";
import { useFreshness, useWakeLock } from "#src/components/venue-hooks.ts";
import { runningOf, type RunningScene, type SceneAnswer } from "#src/lib/big-screen.ts";
import { DEVICE_TIMEOUT_MS } from "#src/lib/device.ts";
import { translatorFor, type Translate } from "#src/lib/language.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { textFor } from "#src/lib/quests.ts";
import type { Board } from "#src/lib/screen-board.ts";
import { driftOf, type Freshness } from "#src/lib/screen-life.ts";
import { FIRST_SHOW, ShowRunner, type Show } from "#src/lib/screen-show.ts";
import { WORN_PICTURES } from "#src/lib/venue-art.ts";
import scenes from "#src/components/scenes.module.css";
import styles from "#src/components/venue.module.css";

const readScene = (scene: RunningScene) =>
  requestJson("GET", `/v1/device/screen/${scene}`, undefined, {}, { timeoutMs: DEVICE_TIMEOUT_MS });

/** Runs these scenes (`ShowRunner`): what to show now, moved on by every answer and every turn. */
function useShow(list: readonly RunningScene[], restart: () => void): Show {
  const [show, setShow] = useState<Show>(FIRST_SHOW);
  const runner = useRef<ShowRunner | null>(null);
  useEffect(() => {
    const made = new ShowRunner({
      read: readScene,
      now: () => Date.now(),
      later: (act, ms) => {
        const timer = setTimeout(act, ms);
        return () => clearTimeout(timer);
      },
      onShow: setShow,
      onUnpaired: restart,
      reload: () => window.location.reload(),
    });
    runner.current = made;
    return () => made.stop();
  }, [restart]);
  useEffect(() => runner.current?.run(list), [list, restart]);
  return show;
}

/** The event's name over the town: before the first answer, and whenever no scene has anything to show. */
function Town({ event, code, t }: Readonly<{ event: string; code: string | null; t: Translate }>) {
  return (
    <div className={styles.arrival}>
      <h1 className={`${styles.bigTitle} ${scriptOf(event)}`} style={sized(event)} dir="auto">
        {event}
      </h1>
      {code === null ? null : (
        <>
          <p className={styles.invite}>{t("venue.join")}</p>
          <CodePlate code={code} />
        </>
      )}
    </div>
  );
}

const LIVE: ReadonlySet<SceneAnswer["scene"]> = new Set(["ranking", "community", "poll", "cheers"]);

/** What changes by the minute, the finale's last push among it: once its answer is old it must not look live. */
const changes = (answer: SceneAnswer): boolean =>
  LIVE.has(answer.scene) || (answer.scene === "finale" && answer.finale?.phase === "push");

/**
 * Every picture a scene draws, loaded with the page: no winner stands beside an empty place while a picture is on its
 * way, and what the screen shows without a network is there by then.
 */
const LATER = [
  "guide-offline",
  "guide-photo",
  "guide-point",
  "guide-wait",
  "guide-crown",
  "lantern-lit",
  "lantern-unlit",
  "quest-vote",
  "medal-gold",
  "medal-silver",
  "medal-bronze",
  ...WORN_PICTURES,
] as const;

type StageProps = Omit<Parameters<typeof VenueStage>[0], "children">;

/** That the screen is catching up, while it is. */
const markOf = (freshness: Freshness, t: Translate) =>
  freshness === "live" ? undefined : <Reconnecting t={t} />;

/** How many winners are on the screen or on their way to it; 0 in every other scene and phase. */
const winnersIn = (answer: SceneAnswer): number =>
  answer.scene === "finale" && answer.finale?.phase === "reveal" ? answer.finale.winners.length : 0;

/** The town's light comes up with the winners: a little while they arrive, and all of it once the first is there. */
const lookOf = (winners: number, shown: number): TownLook =>
  winners === 0 ? "dim" : shown < winners ? "rising" : "lit";

/** The top of a scene. The event's code is not beside the winners, nor where the scene itself shows it large. */
function SceneHead({
  event,
  answer,
  typed,
  mark,
  t,
}: Pick<SceneProps, "answer" | "typed" | "t"> & Readonly<{ event: string; mark: ReactNode }>) {
  const titleKey = titleKeyOf(answer);
  const bare = answer.scene === "join" || winnersIn(answer) > 0;
  return (
    <StageHead
      event={event}
      title={titleKey === undefined ? undefined : t(titleKey)}
      code={bare ? null : typed}
      mark={mark}
    />
  );
}

/**
 * One scene on the stage: its title and the event's code at the top, its line at the foot. Once numbers that change by
 * the minute are old, the foot says that they have stopped; what does not change, a photo or how to join, stays as it is
 * and the top says that the screen is catching up.
 */
function OpenScene({
  event,
  freshness,
  stage,
  ...props
}: Omit<SceneProps, "reveal"> &
  Readonly<{ event: string; freshness: Freshness; stage: StageProps }>) {
  const { answer, show, typed, t } = props;
  const winners = winnersIn(answer);
  const reveal = useReveal(winners, show.revealedAt);
  const old = freshness !== "live" && changes(answer);
  const mark = old ? undefined : markOf(freshness, t);
  const drawn: SceneProps = { ...props, reveal };
  return (
    <VenueStage
      {...stage}
      look={lookOf(winners, reveal.shown)}
      head={<SceneHead event={event} answer={answer} typed={typed} mark={mark} t={t} />}
      foot={old ? <PausedLine t={t} /> : footOf(drawn)}
    >
      <div key={answer.scene} className={`${scenes.scene} ${old ? scenes.old : ""}`}>
        <SceneBody {...drawn} />
      </div>
    </VenueStage>
  );
}

/** The answer of the scene that is up, or undefined while there is none. */
const openOf = (show: Show): SceneAnswer | undefined =>
  show.open === undefined ? undefined : show.kept[show.open]?.answer;

/** A paired big screen that is open: the scenes one after another on the night stage. */
function Scenes({ device, language }: Readonly<{ device: PairedDevice; language: Language }>) {
  const { view, restart } = device;
  const t = translatorFor(language, view.terms);
  useWakeLock();
  const list = (view.scenes ?? []).join(",");
  const running = useMemo(() => runningOf(list === "" ? [] : list.split(",")), [list]);
  const show = useShow(running, restart);
  const answer = openOf(show);
  // A list of winners is final: it cannot grow old, so it stays up as it is however long the connection is gone.
  const final = answer !== undefined && winnersIn(answer) > 0;
  const freshness = useFreshness(final ? null : (show.freshAt ?? device.heardAt));
  const memory: SceneMemory = {
    photo: useRef(0),
    sponsors: useRef(0),
    board: useRef<Board | null>(null),
  };
  const event = textFor(view.event.name, language);
  const stage: StageProps = {
    language,
    label: view.label,
    whole: true,
    drift: driftOf(show.turn),
  };
  if (freshness === "lost") {
    return (
      <VenueStage {...stage} head={<StageHead event={event} />}>
        <Saying picture="guide-offline" role="status">
          {t("state.offline")}
        </Saying>
      </VenueStage>
    );
  }
  return (
    <>
      {answer === undefined ? (
        <VenueStage {...stage} look="open" mark={markOf(freshness, t)}>
          <Town event={event} code={view.join} t={t} />
        </VenueStage>
      ) : (
        <OpenScene
          event={event}
          freshness={freshness}
          stage={stage}
          answer={answer}
          show={show}
          typed={view.join}
          memory={memory}
          terms={view.terms}
          language={language}
          t={t}
        />
      )}
      <Ready names={LATER} />
    </>
  );
}

/**
 * The big screen (T-504, FR-630 to FR-634): pairing first (a code, nothing of the event), then the scenes the team
 * picked, in their order. A shut screen shows the Questify mark (the event ended) or a sentence (the add-on is off).
 */
export function BigScreen({ language }: Readonly<{ language: Language }>) {
  return (
    <DevicePairing kind="screen" language={language}>
      {(device) =>
        device.view.shut === "event_ended" || device.view.shut === "feature_off" ? (
          <ShutStage
            view={device.view}
            shut={device.view.shut}
            why="screen.off"
            language={language}
          />
        ) : (
          <Scenes device={device} language={language} />
        )
      }
    </DevicePairing>
  );
}
