import { cueFile } from "#src/platform/cue-files.ts";
import type { Cue } from "#src/platform/sound.ts";

/** The few parts of the browser's Web Audio this file uses. */
type Speaker = {
  currentTime: number;
  destination: unknown;
  state: string;
  resume: () => Promise<void>;
  decodeAudioData: (bytes: ArrayBuffer) => Promise<unknown>;
  createBufferSource: () => {
    buffer: unknown;
    connect: (to: unknown) => unknown;
    start: () => void;
  };
};

/** A sound that is this late no longer belongs to what the person sees, so it is not played. */
const LATE_SECONDS = 0.3;

let engine: Speaker | undefined;
const loaded = new Map<Cue, Promise<unknown>>();

/** A browser gets the address of a file, as text or inside an object, depending on the bundler. */
const addressOf = (file: unknown): string =>
  typeof file === "string" ? file : ((file as { uri?: string }).uri ?? "");

async function read(speaker: Speaker, cue: Cue): Promise<unknown> {
  const answer = await fetch(addressOf(cueFile(cue)));
  if (!answer.ok) throw new Error("The sound is not there.");
  return speaker.decodeAudioData(await answer.arrayBuffer());
}

function load(speaker: Speaker, cue: Cue): Promise<unknown> {
  const known = loaded.get(cue);
  if (known) return known;
  const sound = read(speaker, cue);
  loaded.set(cue, sound);
  sound.catch(() => loaded.delete(cue));
  return sound;
}

/** Nothing is fetched before the person turned sounds on. The first cue also fetches the seal, so it lands on time. */
export async function playTone(cue: Cue) {
  const Context = (globalThis as { AudioContext?: new () => Speaker }).AudioContext;
  if (!Context) return;
  const speaker = (engine ??= new Context());
  if (speaker.state === "suspended") await speaker.resume();
  const asked = speaker.currentTime;
  const sound = await load(speaker, cue);
  void load(speaker, "win").catch(() => undefined);
  if (speaker.currentTime - asked > LATE_SECONDS) return;
  const source = speaker.createBufferSource();
  source.buffer = sound;
  source.connect(speaker.destination);
  source.start();
}

/** Operator mode does not exist in a browser (T-803): only its names do, for the pages that share this file's callers. */
export const playAnswer = playTone;
export async function workAloud() {}
