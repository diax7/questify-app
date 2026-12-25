"use client";

import type { Language } from "@questify/shared";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { DeviceMark } from "#src/components/DeviceMark.tsx";
import { Picture, QrSquare, Saying, VenueStage, sized } from "#src/components/VenueStage.tsx";
import {
  DEVICE_TIMEOUT_MS,
  deviceKindKey,
  devicePagePath,
  pairUrl,
  type DeviceKind,
  type PairedView,
} from "#src/lib/device.ts";
import { translatorFor } from "#src/lib/language.ts";
import { pairingStep, type Ask, type Phase } from "#src/lib/pairing.ts";
import { requestJson } from "#src/lib/post-json.ts";
import styles from "#src/components/device.module.css";

const ask: Ask = {
  get: (path) => requestJson("GET", path, undefined, {}, { timeoutMs: DEVICE_TIMEOUT_MS }),
  post: (path, payload) => requestJson("POST", path, payload),
  now: () => Date.now(),
};

/** A paired page of its own kind, as its content is given it. */
export type PairedDevice = Readonly<{
  view: PairedView;
  /** When the server last answered this page. */
  heardAt: number;
  /** Hands back to pairing: an answer said that this device is not paired any more. */
  restart: () => void;
}>;

/** Asks how things stand every 3 seconds for as long as the page is open (`pairingStep`). */
function usePairing(kind: DeviceKind): Readonly<{ phase: Phase; restart: () => void }> {
  const [phase, setPhase] = useState<Phase>({ kind: "starting" });
  const [round, setRound] = useState(0);
  const restart = useCallback(() => {
    setPhase({ kind: "starting" });
    setRound((value) => value + 1);
  }, []);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: Phase = { kind: "starting" };
    const run = async () => {
      const step = await pairingStep(ask, kind, current);
      if (stopped) {
        return;
      }
      current = step.phase;
      setPhase(current);
      timer = setTimeout(() => void run(), step.delayMs);
    };
    void run();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [kind, round]);
  return { phase, restart };
}

/**
 * The pairing every station, kiosk and big-screen page shares (T-309, ADR-239): it asks for a code, shows it as text
 * and as a QR for staff mode, renews it, activates once paired, and hands the paired device to `children`. It shows
 * nothing of any event before that. A device that stops being paired (revoked, ended) drops everything and starts over.
 */
export function DevicePairing({
  kind,
  language,
  children,
}: Readonly<{
  kind: DeviceKind;
  language: Language;
  children: (device: PairedDevice) => ReactNode;
}>) {
  const { phase, restart } = usePairing(kind);
  if (phase.kind !== "paired") {
    return <PairingStage kind={kind} language={language} phase={phase} />;
  }
  return phase.view.kind === kind ? (
    children({ view: phase.view, heardAt: phase.heardAt, restart })
  ) : (
    <OtherKind kind={phase.view.kind} language={language} />
  );
}

/** A device that is paired as another kind: where its own page is. */
function OtherKind({ kind, language }: Readonly<{ kind: DeviceKind; language: Language }>) {
  const t = translatorFor(language);
  return (
    <VenueStage whole language={language}>
      <Saying
        picture="guide-point"
        as="h1"
        more={
          <a className={styles.link} href={devicePagePath(kind, language)}>
            {t("device.pair.openOther")}
          </a>
        }
      >
        {t("device.pair.otherKind", { kind: t(deviceKindKey(kind)) })}
      </Saying>
    </VenueStage>
  );
}

/** One way to pair: where it is done, and right under that what it needs. */
function Way({ path, children }: Readonly<{ path: string; children: ReactNode }>) {
  return (
    <div className={styles.way}>
      <p className={styles.path}>{path}</p>
      <div className={styles.pairCard}>{children}</div>
    </div>
  );
}

/** The two ways to pair, on two cards: the QR for the app's staff mode, and the letters to type in the dashboard. */
function PairingCards({ code, language }: Readonly<{ code: string; language: Language }>) {
  const t = translatorFor(language);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return (
    <div className={styles.ways}>
      <Way path={t("venue.pairApp")}>
        <div className={styles.pairQr}>
          {origin === "" ? null : (
            <QrSquare text={pairUrl(origin, language, code)} label={t("pair.landing.title")} />
          )}
        </div>
      </Way>
      <Way path={t("venue.pairPath")}>
        <p className={styles.pairCode} style={sized(code)} dir="ltr" lang="en">
          {code}
        </p>
      </Way>
    </div>
  );
}

/** A page that is not paired yet: what it will be, its code, and where to use it. Never anything of an event. */
function PairingStage({
  kind,
  language,
  phase,
}: Readonly<{ kind: DeviceKind; language: Language; phase: Exclude<Phase, { kind: "paired" }> }>) {
  const t = translatorFor(language);
  return (
    <VenueStage language={language}>
      <div className={styles.pairing}>
        <div className={styles.pairHead}>
          <DeviceMark />
          <h1 className={styles.kind}>{t(deviceKindKey(kind))}</h1>
        </div>
        {phase.kind === "pending" ? (
          <>
            <PairingCards code={phase.code} language={language} />
            <p className={styles.waiting}>{t("device.pair.waiting")}</p>
          </>
        ) : (
          <div className={styles.soon} role="status">
            <Picture name="guide-wait" className={styles.soonPicture} />
            <p className={styles.waiting}>
              {t(phase.kind === "busy" ? "device.pair.busy" : "device.pair.starting")}
            </p>
          </div>
        )}
      </div>
    </VenueStage>
  );
}
