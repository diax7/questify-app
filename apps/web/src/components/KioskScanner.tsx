"use client";

import type { Language, MessageKey } from "@questify/shared";
import { useRef, type RefObject } from "react";
import { DevicePairing, type PairedDevice } from "#src/components/DevicePairing.tsx";
import { DeviceStage, EmptySquare, ShutStage } from "#src/components/DeviceStage.tsx";
import { KioskCover } from "#src/components/KioskCover.tsx";
import { useCamera, useDecoder, useScans, type Camera } from "#src/components/kiosk-hooks.ts";
import { Ready } from "#src/components/VenueStage.tsx";
import { useFreshness, useWakeLock } from "#src/components/venue-hooks.ts";
import { shutKey } from "#src/lib/device.ts";
import { coverOf, kioskShutKey, type Facing } from "#src/lib/kiosk.ts";
import { translatorFor, type Translate } from "#src/lib/language.ts";
import { useOnline } from "#src/lib/use-online.ts";
import { WORN_PICTURES } from "#src/lib/venue-art.ts";
import { Button } from "#src/ui/Button.tsx";
import styles from "#src/components/device.module.css";

/** What the one button under the camera does next. */
const ACTIONS = {
  idle: "kiosk.camera.allow",
  starting: "common.loading",
  live: "kiosk.camera.switch",
  denied: "common.retry",
  none: "common.retry",
} as const satisfies Record<Camera, MessageKey>;

/** The square while the kiosk cannot see anyone: the guide with its camera, or why it cannot, and what the team does. */
function NoCamera({
  camera,
  failed,
  t,
}: Readonly<{ camera: Camera; failed: boolean; t: Translate }>) {
  if (failed) {
    return (
      <EmptySquare picture="guide-repair" role="alert">
        {t("kiosk.scannerFailed")}
      </EmptySquare>
    );
  }
  if (camera === "denied") {
    return (
      <EmptySquare
        picture={<CameraBlocked />}
        role="alert"
        more={<p className={styles.allow}>{t("venue.cameraPath")}</p>}
      >
        {t("venue.cameraBlocked")}
      </EmptySquare>
    );
  }
  return camera === "none" ? (
    <EmptySquare picture="guide-photo" role="alert">
      {t("kiosk.camera.none")}
    </EmptySquare>
  ) : (
    <EmptySquare picture="guide-photo" />
  );
}

/** A camera with a line through it: this browser does not let the page see. */
function CameraBlocked() {
  return (
    <svg
      className={styles.blocked}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 5.2 9 3.5h6l1.4 2.4h2.8a2 2 0 0 1 2 2v9.4M18.6 19.6H4.8a2 2 0 0 1-2-2V7.9a2 2 0 0 1 1.7-2" />
      <path d="M9.4 9.9a4 4 0 0 0 5.6 5.7M12.7 8.6a4 4 0 0 1 3.2 3.4" />
      <path d="m3 2.6 18.4 18.8" />
    </svg>
  );
}

/** The view's classes. It stands in its place before the camera is on, unseen: one that is not laid out may refuse to play. */
const viewOf = (live: boolean, facing: Facing): string =>
  `${styles.video} ${live ? styles.on : ""} ${facing === "user" ? styles.mirrored : ""}`;

/**
 * The camera's square: its picture, mirrored like a mirror for the front camera, or why there is none. A ring around it
 * says that a code was caught, so on a slow network nobody takes the phone away too early or holds it up in doubt.
 */
function CameraSquare({
  camera,
  facing,
  failed,
  caught,
  video,
  t,
}: Readonly<{
  camera: Camera;
  facing: Facing;
  failed: boolean;
  caught: boolean;
  video: RefObject<HTMLVideoElement | null>;
  t: Translate;
}>) {
  const live = camera === "live" && !failed;
  return (
    <div className={`${styles.camera} ${caught ? styles.caught : ""}`}>
      <video
        ref={video}
        className={viewOf(live, facing)}
        aria-hidden={!live}
        muted
        playsInline
        autoPlay
        aria-label={t("kiosk.camera.label")}
      />
      {live ? null : <NoCamera camera={camera} failed={failed} t={t} />}
    </div>
  );
}

/**
 * The button under the camera. It is one button whose name and act change with the camera, so a person on the keyboard
 * is never left without it.
 */
function CameraButton({
  camera,
  failed,
  start,
  flip,
  t,
}: Readonly<{
  camera: Camera;
  failed: boolean;
  start: () => void;
  flip: () => void;
  t: Translate;
}>) {
  const busy = camera === "starting";
  const live = camera === "live" && !failed;
  const act = failed ? () => window.location.reload() : live ? flip : start;
  return (
    <Button
      variant={live ? "secondary" : "primary"}
      className={live ? styles.quietAction : styles.action}
      aria-disabled={busy}
      aria-busy={busy}
      onClick={busy ? undefined : act}
    >
      {t(failed ? "common.retry" : ACTIONS[camera])}
    </Button>
  );
}

/** An open kiosk. When it closes or is unpaired this goes, and with it the camera and any pending request for it. */
function LiveReader({
  device,
  allowed,
  language,
  t,
}: Readonly<{
  device: PairedDevice;
  allowed: RefObject<boolean>;
  language: Language;
  t: Translate;
}>) {
  const video = useRef<HTMLVideoElement | null>(null);
  const { camera, facing, start, flip } = useCamera(video, allowed);
  const online = useOnline();
  const fresh = useFreshness(device.heardAt) === "live";
  const offline = !online || !fresh;
  const { card, cards, banner, caught, read } = useScans(device.restart);
  const failed = useDecoder(video, camera === "live" && !offline, read);
  const { terms } = device.view;
  const reads = camera === "live" && !failed;
  return (
    <DeviceStage
      view={device.view}
      language={language}
      t={t}
      cover={
        <KioskCover
          cover={coverOf(card, banner, offline)}
          turn={cards}
          terms={terms}
          language={language}
          t={t}
        />
      }
      hint={reads ? { picture: "kiosk-show", words: t("kiosk.show") } : null}
    >
      <CameraSquare
        camera={camera}
        facing={facing}
        failed={failed}
        caught={caught}
        video={video}
        t={t}
      />
      <CameraButton camera={camera} failed={failed} start={start} flip={flip} t={t} />
    </DeviceStage>
  );
}

/** The pictures of the cards that come up after a scan or without a network, which are on the screen for seconds. */
const LATER = [
  "guide-cheer",
  "guide-guard",
  "guide-offline",
  "guide-wait",
  "check",
  ...WORN_PICTURES,
] as const;

function Kiosk({ device, language }: Readonly<{ device: PairedDevice; language: Language }>) {
  const { view } = device;
  useWakeLock();
  const allowed = useRef(false);
  if (view.shut !== null) {
    const why = kioskShutKey(view.shut) ?? shutKey(view.shut);
    return <ShutStage view={view} shut={view.shut} why={why} language={language} />;
  }
  return (
    <>
      <LiveReader
        device={device}
        allowed={allowed}
        language={language}
        t={translatorFor(language, view.terms)}
      />
      <Ready names={LATER} />
    </>
  );
}

/** The kiosk page (T-309b, FR-315): pairing first, then the camera that reads players' live codes with no staff by. */
export function KioskScanner({ language }: Readonly<{ language: Language }>) {
  return (
    <DevicePairing kind="kiosk" language={language}>
      {(device) => <Kiosk device={device} language={language} />}
    </DevicePairing>
  );
}
