"use client";

import type { Language } from "@questify/shared";
import { useEffect, useState } from "react";
import { DevicePairing, type PairedDevice } from "#src/components/DevicePairing.tsx";
import { DeviceStage, EmptySquare, ShutStage } from "#src/components/DeviceStage.tsx";
import { QrSquare, Ready, Reconnecting } from "#src/components/VenueStage.tsx";
import { useFreshness, useWakeLock } from "#src/components/venue-hooks.ts";
import {
  DEVICE_TIMEOUT_MS,
  codeEndsInMs,
  screenStepOf,
  shutKey,
  type HeldCode,
  type ScreenShown,
} from "#src/lib/device.ts";
import { translatorFor, type Translate } from "#src/lib/language.ts";
import { requestJson } from "#src/lib/post-json.ts";
import styles from "#src/components/device.module.css";

const readCode = () =>
  requestJson("GET", "/v1/device/screen-code", undefined, {}, { timeoutMs: DEVICE_TIMEOUT_MS });

/**
 * The code loop (FR-314): fetch, show, and fetch again when it changes (plus jitter), timed from each answer and never
 * from this screen's clock. It rests while the quest is shut. Offline or on an error the current code stays only until
 * its grace ends, then "Reconnecting…" and no code (never a dead one). A 401 hands back to pairing.
 */
function useScreenCode(open: boolean, restart: () => void): ScreenShown {
  const [shown, setShown] = useState<ScreenShown>({ kind: "loading" });
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let held: HeldCode | undefined;
    const fetchCode = async () => {
      const step = screenStepOf(await readCode(), held, Date.now(), Math.random());
      if (stopped) {
        return;
      }
      if (step.restart) {
        restart();
        return;
      }
      held = step.held;
      setShown(step.shown);
      timer = setTimeout(() => void fetchCode(), step.delayMs);
    };
    void fetchCode();
    return () => {
      stopped = true;
      clearTimeout(timer);
      setShown({ kind: "loading" });
    };
  }, [open, restart]);
  useEffect(() => {
    if (shown.kind !== "code") {
      return undefined;
    }
    // The code goes when its life is over, even while a question about the next one is still hanging.
    const timer = setTimeout(
      () => setShown({ kind: "reconnecting" }),
      codeEndsInMs(shown, Date.now()),
    );
    return () => clearTimeout(timer);
  }, [shown]);
  return shown;
}

/** The code on its white card, with the time it has left under it. `key` it by the code: each one starts a full bar. */
function CodeCard({ held, label }: Readonly<{ held: HeldCode; label: string }>) {
  const [gone] = useState(() => Math.max(0, Date.now() - held.at));
  return (
    <div className={styles.codeCard}>
      <QrSquare text={held.code.url} label={label} />
      <div className={styles.bar} aria-hidden="true">
        <div
          className={styles.barFill}
          style={{
            animationDuration: `${held.code.changesInMs}ms`,
            animationDelay: `${-gone}ms`,
          }}
        />
      </div>
    </div>
  );
}

/** Why a station shows no code at all, or null while it shows one or is about to. */
function shutOf(shut: string | null, shown: ScreenShown): string | null {
  if (shut !== null) {
    return shut;
  }
  if (shown.kind === "shut") {
    return shown.shut;
  }
  return shown.kind === "off" ? "feature_off" : null;
}

/** The square: the code, or why there is none at this moment. */
function CodeSquare({ shown, t }: Readonly<{ shown: ScreenShown; t: Translate }>) {
  if (shown.kind === "code") {
    return <CodeCard key={shown.code.url} held={shown} label={t("station.scan")} />;
  }
  return shown.kind === "reconnecting" ? (
    <EmptySquare picture="guide-offline" role="status">
      {t("device.reconnecting")}
    </EmptySquare>
  ) : (
    <EmptySquare picture="guide-wait" role="status">
      {t("device.pair.starting")}
    </EmptySquare>
  );
}

/** A station whose quest is open. While its code is still good but nothing answers any more, the corner says so. */
function OpenStation({
  device,
  shown,
  language,
  t,
}: Readonly<{ device: PairedDevice; shown: ScreenShown; language: Language; t: Translate }>) {
  const freshness = useFreshness(device.heardAt);
  const code = shown.kind === "code";
  return (
    <>
      <DeviceStage
        view={device.view}
        language={language}
        t={t}
        mark={code && freshness !== "live" ? <Reconnecting t={t} /> : undefined}
        hint={code ? { picture: "phone", words: t("station.scan") } : null}
        resting={shown.kind === "reconnecting"}
      >
        <CodeSquare shown={shown} t={t} />
      </DeviceStage>
      <Ready names={["guide-offline"]} />
    </>
  );
}

function Station({ device, language }: Readonly<{ device: PairedDevice; language: Language }>) {
  const { view, restart } = device;
  useWakeLock();
  const shown = useScreenCode(view.shut === null, restart);
  const shut = shutOf(view.shut, shown);
  if (shut !== null) {
    const why = shut === "feature_off" ? "device.notAvailable" : shutKey(shut);
    return <ShutStage view={view} shut={shut} why={why} language={language} />;
  }
  const t = translatorFor(language, view.terms);
  return <OpenStation device={device} shown={shown} language={language} t={t} />;
}

/** The station page (T-309, FR-314): pairing first, then the quest's rotating code in big type for a TV or tablet. */
export function StationScreen({ language }: Readonly<{ language: Language }>) {
  return (
    <DevicePairing kind="station" language={language}>
      {(device) => <Station device={device} language={language} />}
    </DevicePairing>
  );
}
