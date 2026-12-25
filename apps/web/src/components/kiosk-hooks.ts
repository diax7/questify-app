"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { DEVICE_TIMEOUT_MS } from "#src/lib/device.ts";
import {
  KIOSK_CARD_MS,
  KIOSK_FRAME_MS,
  KIOSK_RETRY_MS,
  cardMsOf,
  createDecoder,
  createKioskReader,
  frameSize,
  storeFacing,
  storedFacing,
  type Facing,
  type KioskBanner,
  type KioskCard,
  type KioskOutcome,
} from "#src/lib/kiosk.ts";
import { qrReader } from "#src/lib/kiosk-reader.ts";
import { requestJson } from "#src/lib/post-json.ts";

export type Camera = "idle" | "starting" | "live" | "denied" | "none";

function cameraFailure(error: unknown): Camera {
  const name = (error as { name?: string } | null)?.name;
  return name === "NotAllowedError" || name === "SecurityError" ? "denied" : "none";
}

function closeStream(stream: MediaStream | null) {
  for (const track of stream?.getTracks() ?? []) {
    track.stop();
  }
}

/** The camera's stream. A browser that has none to give fails like a device without a camera. */
const openCamera = (facing: Facing): Promise<MediaStream> =>
  navigator.mediaDevices?.getUserMedia({ video: { facingMode: facing }, audio: false }) ??
  Promise.reject(new Error("no camera"));

const localStore = (): Storage | undefined => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

export type KioskCamera = Readonly<{
  camera: Camera;
  /** The front camera by default, or the one this device was switched to. */
  facing: Facing;
  start: () => void;
  flip: () => void;
}>;

/**
 * The camera (FR-315): opened on a tap ("Allow the camera", as iOS Safari wants a gesture), muted and inline. Its frames
 * stay on this page: only a decoded string is ever sent. `allowed` lives above the reader, so a kiosk that was paused
 * opens its camera again by itself, and so does one whose camera was unplugged or taken by another app: nobody has to go
 * round and tap every tablet.
 */
export function useCamera(
  video: RefObject<HTMLVideoElement | null>,
  allowed: RefObject<boolean>,
): KioskCamera {
  const [camera, setCamera] = useState<Camera>("idle");
  const [facing, setFacing] = useState<Facing>("user");
  const stream = useRef<MediaStream | null>(null);
  const generation = useRef(0);
  const stop = useCallback(() => {
    generation.current += 1;
    closeStream(stream.current);
    stream.current = null;
  }, []);
  const open = useCallback(
    async (wanted: Facing, quiet = false) => {
      stop();
      const request = generation.current;
      const current = () => request === generation.current;
      const end = (as: Camera) => {
        if (current()) {
          stop();
          setCamera(as);
        }
      };
      setFacing(wanted);
      if (!quiet) {
        setCamera("starting");
      }
      try {
        const opened = await openCamera(wanted);
        if (!current() || video.current === null) {
          // A permission sheet may be open for longer than the kiosk's pairing.
          closeStream(opened);
          return;
        }
        stream.current = opened;
        // A camera that is unplugged must not leave its last picture standing as if it were reading.
        opened.getVideoTracks()[0]?.addEventListener("ended", () => end("none"));
        video.current.srcObject = opened;
        await video.current.play();
        if (current()) {
          allowed.current = true;
          setCamera("live");
        }
      } catch (error) {
        end(cameraFailure(error));
      }
    },
    [allowed, stop, video],
  );
  useEffect(() => {
    const remembered = storedFacing(localStore());
    if (allowed.current) {
      void open(remembered);
    } else {
      setFacing(remembered);
    }
    return stop;
  }, [allowed, open, stop]);
  useEffect(() => {
    if (camera !== "none" || !allowed.current) {
      return undefined;
    }
    const again = setInterval(() => void open(facing, true), KIOSK_RETRY_MS);
    return () => clearInterval(again);
  }, [allowed, camera, facing, open]);
  return {
    camera,
    facing,
    start: () => void open(facing),
    flip: () => {
      const next: Facing = facing === "user" ? "environment" : "user";
      storeFacing(localStore(), next);
      void open(next);
    },
  };
}

/** Draws the camera's frame to the canvas at the size it is decoded at, or null while there is none. */
function frameOf(video: HTMLVideoElement | null, canvas: HTMLCanvasElement): ImageData | null {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null || video === null || video.videoWidth === 0) {
    return null;
  }
  const size = frameSize(video.videoWidth, video.videoHeight);
  canvas.width = size.width;
  canvas.height = size.height;
  context.drawImage(video, 0, 0, size.width, size.height);
  return context.getImageData(0, 0, size.width, size.height);
}

/**
 * Decodes the camera 4 times a second on this device (ADR-245): the frame is drawn to a canvas at most 640 pixels on its
 * longest side and read for one QR code by the self-hosted zxing-wasm reader, loaded by this page alone. Answers whether
 * the reader could not be brought up. It is fetched with the page, before anyone allows the camera, and tried again by
 * itself after a failure: nobody stands beside a kiosk.
 */
export function useDecoder(
  video: RefObject<HTMLVideoElement | null>,
  running: boolean,
  onText: (text: string) => void,
): boolean {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    void qrReader().catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!running) {
      return undefined;
    }
    let stopped = false;
    let busy = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const canvas = document.createElement("canvas");
    const onFailed = (error: unknown) => {
      // The browser console is the only log a kiosk page has; the error's name only, no personal data.
      // oxlint-disable-next-line no-console
      console.error("kiosk.decoder_failed", (error as { name?: string } | null)?.name ?? "unknown");
      if (!stopped) {
        setFailed(true);
        retry = setTimeout(() => setAttempt((count) => count + 1), KIOSK_RETRY_MS);
      }
    };
    const onReady = () => {
      if (!stopped) {
        setFailed(false);
      }
    };
    const decoder = createDecoder(qrReader, onFailed, onReady);
    const readFrame = async (image: ImageData) => {
      busy = true;
      const text = await decoder.read(image);
      busy = false;
      if (!stopped && text !== undefined) {
        onText(text);
      }
    };
    const timer = setInterval(() => {
      const image = busy || decoder.failed() ? null : frameOf(video.current, canvas);
      if (image !== null) {
        void readFrame(image);
      }
    }, KIOSK_FRAME_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
      clearTimeout(retry);
    };
  }, [attempt, running, onText, video]);
  return failed;
}

/** The scans: each decoded string through the kiosk reader, the card of its answer, and why it reads no one. */
export function useScans(restart: () => void): Readonly<{
  card: KioskCard | null;
  /** How many cards came up so far. */
  cards: number;
  banner: KioskBanner | null;
  /** A code was caught and its answer is on the way. */
  caught: boolean;
  read: (text: string) => void;
}> {
  const [caught, setCaught] = useState(false);
  const [card, setCard] = useState<KioskCard | null>(null);
  const [cards, setCards] = useState(0);
  const [banner, setBanner] = useState<KioskBanner | null>(null);
  const until = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onOutcome = useCallback(
    (outcome: KioskOutcome) => {
      setCaught(false);
      if (outcome.kind === "unpaired") {
        restart();
        return;
      }
      clearTimeout(timer.current);
      if (outcome.kind === "card") {
        setBanner(null);
        setCard(outcome.card);
        setCards((before) => before + 1);
        timer.current = setTimeout(() => setCard(null), cardMsOf(outcome.card));
        return;
      }
      const forMs = outcome.kind === "slowed" ? outcome.forMs : KIOSK_CARD_MS;
      until.current = Date.now() + forMs;
      setCard(null);
      setBanner(outcome.kind);
      timer.current = setTimeout(() => setBanner(null), forMs);
    },
    [restart],
  );
  const reader = useMemo(
    () =>
      createKioskReader({
        send: (code, key) =>
          requestJson(
            "POST",
            "/v1/device/kiosk-scans",
            { code },
            { "idempotency-key": key },
            { timeoutMs: DEVICE_TIMEOUT_MS },
          ),
        newKey: () => crypto.randomUUID(),
        now: () => Date.now(),
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        onCaught: () => setCaught(true),
        onOutcome,
      }),
    [onOutcome],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  const read = useCallback(
    (text: string) => {
      if (Date.now() >= until.current) {
        reader.read(text);
      }
    },
    [reader],
  );
  return { card, cards, banner, caught, read };
}
