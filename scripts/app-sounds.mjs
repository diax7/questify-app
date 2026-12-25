#!/usr/bin/env node
/**
 * Questify's own sounds, made here and not bought: an oud-like string, a small brass bell, a frame drum and a lantern
 * that catches light. `node scripts/app-sounds.mjs` writes `apps/app/assets/sounds/`; `--check` only compares.
 * Everything is computed from fixed numbers, so the same script always writes the same bytes.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RATE = 32_000;
const OUT = join(dirname(fileURLToPath(import.meta.url)), "../apps/app/assets/sounds");

/** A small random source with a fixed seed: noise that is the same on every machine. */
function noise(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2_147_483_648 - 1;
  };
}

const at = (seconds) => Math.round(seconds * RATE);
const silence = (seconds) => new Float64Array(at(seconds));

/** One struck partial after another: the voice of bells, wood and drums. */
function partials(out, start, hertz, voice) {
  const { ratios, levels, fades, gain, attack = 0.0015, fall = 0, fallTime = 0.03 } = voice;
  const from = at(start);
  ratios.forEach((ratio, index) => {
    const fade = fades[index];
    const last = Math.min(out.length, from + at(fade * 7));
    let phase = index * 0.7;
    for (let i = from; i < last; i++) {
      const time = (i - from) / RATE;
      const bend = 1 + fall * Math.exp(-time / fallTime);
      phase += (2 * Math.PI * hertz * ratio * bend) / RATE;
      const swell = Math.min(1, time / attack);
      out[i] += Math.sin(phase) * levels[index] * gain * swell * Math.exp(-time / fade);
    }
  });
}

/** A small brass bell. Two strings of partials a hair apart make it shimmer. */
function bell(out, start, hertz, gain, length) {
  const ratios = [1, 2.004, 2.756, 4.07, 5.404, 8.933];
  const levels = [1, 0.36, 0.42, 0.16, 0.14, 0.05];
  const fades = [1, 0.62, 0.46, 0.3, 0.2, 0.1].map((part) => part * length);
  partials(out, start, hertz, { ratios, levels, fades, gain: gain * 0.6 });
  partials(out, start, hertz * 1.0021, { ratios, levels, fades, gain: gain * 0.4 });
}

/** The burst that sets a string moving: soft noise, picked near the bridge, always equally strong. */
function burst(size, seed) {
  const random = noise(seed);
  let soft = 0;
  const raw = Float64Array.from({ length: size + 1 }, () => (soft += 0.42 * (random() - soft)));
  const spot = Math.max(1, Math.round(size * 0.17));
  const picked = raw.map((value, i) => value - raw[(i + spot) % (size + 1)]);
  const power = Math.sqrt(picked.reduce((sum, value) => sum + value * value, 0) / picked.length);
  return picked.map((value) => (value * 0.3) / power);
}

/** The filter inside the string: how much of the last reading it keeps, which is also how late it answers. */
const DAMP = 0.38;

/** A plucked string (Karplus-Strong) with the soft attack and the wooden body of an oud. */
export function pluck(out, start, hertz, gain, length, seed) {
  const period = RATE / hertz - DAMP;
  const size = Math.floor(period);
  const slip = period - size;
  const line = burst(size, seed);
  const keep = 10 ** ((-3 * period) / RATE / length);
  const from = at(start);
  const last = Math.min(out.length, from + at(length * 1.6));
  let index = 0;
  let before = 0;
  let body = 0;
  for (let i = from; i < last; i++) {
    const next = (index + 1) % (size + 1);
    const read = line[index] * slip + line[next] * (1 - slip);
    line[index] = ((1 - DAMP) * read + DAMP * before) * keep;
    before = read;
    index = next;
    body += 0.09 * (read - body);
    const swell = Math.min(1, (i - from) / (RATE * 0.002));
    out[i] += (read * 1.6 + body * 1.4) * gain * swell;
  }
}

/** Two strings a few cents apart, the way an oud is strung. */
function course(out, start, hertz, gain, length, seed) {
  pluck(out, start, hertz * 0.9988, gain * 0.55, length, seed);
  pluck(out, start + 0.0012, hertz * 1.0012, gain * 0.55, length, seed + 17);
}

/** Air: noise through one moving filter. `path` holds the pitch and the loudness over time. */
function air(out, start, seconds, gain, path, seed, sharp = 1.6) {
  const random = noise(seed);
  const from = at(start);
  const total = at(seconds);
  let low = 0;
  let band = 0;
  for (let i = 0; i < total && from + i < out.length; i++) {
    const { hertz, level } = path(i / total);
    const tune = 2 * Math.sin((Math.PI * Math.min(hertz, RATE / 6)) / RATE);
    low += tune * band;
    const high = random() - low - band / sharp;
    band += tune * high;
    out[from + i] += band * level * gain;
  }
}

/** The seal meets the paper: a soft drum that a phone speaker can still play. */
function press(out, start, gain) {
  partials(out, start, 96, {
    ratios: [1, 2.1, 3.4],
    levels: [1, 0.62, 0.34],
    fades: [0.07, 0.045, 0.024],
    gain,
    fall: 0.9,
    fallTime: 0.022,
  });
  air(out, start, 0.05, gain * 0.7, (t) => ({ hertz: 900 - 500 * t, level: (1 - t) ** 2 }), 5);
}

/** The small rings on the frame of the drum. */
const rings = (t) => ({ hertz: 5200, level: (1 - t) ** 3 });

/** The frame drum: "dum" in the middle of the skin, "tek" on its edge. */
function drum(out, start, gain, kind) {
  const deep = kind === "dum";
  partials(out, start, deep ? 118 : 396, {
    ratios: [1, 1.59, 2.14, 2.92],
    levels: deep ? [1, 0.5, 0.34, 0.2] : [0.6, 0.6, 0.5, 0.3],
    fades: deep ? [0.16, 0.09, 0.06, 0.03] : [0.045, 0.03, 0.022, 0.015],
    gain,
    fall: deep ? 0.35 : 0.1,
  });
  air(out, start, 0.12, gain * (deep ? 0.12 : 0.3), rings, deep ? 21 : 22, 2.4);
}

/** Wood on wood: the smallest sound in the set. */
function wood(out, start, hertz, gain) {
  partials(out, start, hertz, {
    ratios: [1, 2.32, 4.1],
    levels: [1, 0.5, 0.24],
    fades: [0.02, 0.011, 0.006],
    gain,
    attack: 0.0006,
  });
}

/** A warm chord that swells and leaves: the light of the lantern. */
function glow(out, start, notes, gain, seconds) {
  const from = at(start);
  const total = Math.min(at(seconds), out.length - from);
  notes.forEach((hertz, index) => {
    for (let i = 0; i < total; i++) {
      const t = i / total;
      const level = Math.sin(Math.PI * t ** 0.55) ** 1.4;
      const angle = (2 * Math.PI * hertz * i) / RATE + index;
      out[from + i] +=
        (Math.sin(angle) + 0.22 * Math.sin(2 * angle)) * level * (gain / notes.length);
    }
  });
}

/** A small stone room, so that nothing sounds as if it came from a test bench. */
function room(dry, wet) {
  const out = Float64Array.from(dry);
  for (const [delay, keep] of [
    [0.0297, 0.62],
    [0.0371, 0.58],
    [0.0411, 0.55],
    [0.0437, 0.52],
  ]) {
    const size = at(delay);
    const line = new Float64Array(size);
    let soft = 0;
    for (let i = 0; i < dry.length; i++) {
      const read = line[i % size];
      soft += 0.45 * (read - soft);
      line[i % size] = dry[i] + soft * keep;
      out[i] += (read * wet) / 4;
    }
  }
  return out;
}

/** Takes away what a phone cannot play, sets the loudest point, and closes both ends softly. */
function finish(raw, peak) {
  let slow = 0;
  const clean = raw.map((value) => {
    slow += (2 * Math.PI * 70 * (value - slow)) / RATE;
    return value - slow;
  });
  const top = clean.reduce((most, value) => Math.max(most, Math.abs(value)), 1e-9);
  const tail = Math.min(at(0.06), clean.length);
  return clean.map((value, i) => {
    const shaped = Math.tanh((value / top) * 1.15) / Math.tanh(1.15);
    const end = Math.min(1, (clean.length - 1 - i) / tail);
    return shaped * peak * end * Math.min(1, i / 16);
  });
}

function wav(samples) {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + samples.length * 2, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((value, i) => data.writeInt16LE(Math.round(value * 32_767), 44 + i * 2));
  return data;
}

// The notes: D major without its half steps, the bright side of the Gulf's wedding songs.
const D4 = 293.66;
const FS4 = 369.99;
const A4 = 440;
const B4 = 493.88;
const D5 = 587.33;
const E5 = 659.26;
const FS5 = 739.99;
const A5 = 880;
const D6 = 1174.66;
const FS6 = 1479.98;
const A6 = 1760;

/** The breath of a wick that takes the flame. */
const flame = (t) => ({
  hertz: 420 + 1900 * Math.sin(Math.PI * t ** 0.6),
  level: Math.sin(Math.PI * t ** 0.5) ** 2,
});

/** What each sound says. The names are the app's cues (`apps/app/src/platform/sound.ts`). */
const SOUNDS = {
  /** A button, a tab. */
  tap: { seconds: 0.09, peak: 0.34, wet: 0, draw: (out) => wood(out, 0, 760, 1) },
  /** A page or a step turns, a switch goes on. */
  turn: {
    seconds: 0.34,
    peak: 0.42,
    wet: 0.2,
    draw: (out) => {
      wood(out, 0, 620, 0.5);
      course(out, 0.012, D5, 0.8, 0.5, 31);
      bell(out, 0.05, A5, 0.16, 0.12);
    },
  },
  /** The seal meets the paper: a quest is yours. */
  win: {
    seconds: 1.55,
    peak: 0.86,
    wet: 0.34,
    draw: (out) => {
      press(out, 0, 0.95);
      course(out, 0.035, A4, 0.75, 0.9, 41);
      course(out, 0.125, D5, 0.8, 0.9, 42);
      course(out, 0.215, FS5, 0.85, 1, 43);
      course(out, 0.33, A5, 0.95, 1.2, 44);
      bell(out, 0.335, A5, 0.4, 0.42);
      bell(out, 0.42, D6, 0.3, 0.46);
    },
  },
  /** Coins drop into the purse, faster and faster. */
  coins: {
    seconds: 0.82,
    peak: 0.62,
    wet: 0.18,
    draw: (out) => {
      const drops = [0, 0.115, 0.215, 0.3, 0.37, 0.43];
      const tones = [2093, 2349, 2217, 2489, 2349, 2794];
      drops.forEach((time, i) => {
        bell(out, time, tones[i], 0.42 + i * 0.07, 0.055 + i * 0.012);
        wood(out, time, 1900, 0.12);
      });
    },
  },
  /** A lantern on the trail catches light. */
  light: {
    seconds: 1.3,
    peak: 0.46,
    wet: 0.36,
    draw: (out) => {
      air(out, 0, 0.46, 0.5, flame, 61, 1.2);
      glow(out, 0.1, [D4, A4, D5, FS5], 0.95, 1.1);
      bell(out, 0.3, D6, 0.26, 0.34);
      bell(out, 0.39, FS6, 0.16, 0.3);
    },
  },
  /** A new level, a stage found, everybody's goal reached: the drum joins in. */
  level: {
    seconds: 2.5,
    peak: 0.9,
    wet: 0.38,
    draw: (out) => {
      const beats = [
        [0, "dum"],
        [0.21, "tek"],
        [0.315, "tek"],
        [0.42, "dum"],
        [0.63, "tek"],
        [0.84, "dum"],
      ];
      for (const [time, kind] of beats) drum(out, time, kind === "dum" ? 0.8 : 0.42, kind);
      const tune = [
        [0, D5],
        [0.21, E5],
        [0.315, FS5],
        [0.42, A5],
        [0.63, FS5],
        [0.735, A5],
        [0.84, D6],
      ];
      tune.forEach(([time, note], i) => course(out, time, note, 0.72 + i * 0.03, 1.1, 71 + i));
      course(out, 0.84, A4, 0.5, 1.4, 90);
      [D6, FS6, A6].forEach((note, i) => bell(out, 0.85 + i * 0.075, note, 0.3 - i * 0.06, 0.62));
    },
  },
  /** Not yet: wait, or look again. Two calm notes going down. */
  warn: {
    seconds: 0.62,
    peak: 0.6,
    wet: 0.16,
    draw: (out) => {
      course(out, 0, B4, 0.9, 0.42, 51);
      course(out, 0.15, FS4, 1, 0.5, 52);
      wood(out, 0, 460, 0.3);
      wood(out, 0.15, 400, 0.3);
    },
  },
  /** No. Two dull knocks, never a buzzer. */
  error: {
    seconds: 0.5,
    peak: 0.68,
    wet: 0.1,
    draw: (out) => {
      for (const time of [0, 0.14]) {
        drum(out, time, 0.8, "dum");
        course(out, time, D4 / 2, 0.7, 0.2, 55);
        wood(out, time, 330, 0.7);
      }
    },
  },
  /** The operator's yes: short and high, so it is heard over a hall. */
  pass: {
    seconds: 0.46,
    peak: 0.92,
    wet: 0.08,
    draw: (out) => {
      bell(out, 0, D6, 0.8, 0.09);
      bell(out, 0.085, A6, 1, 0.13);
      wood(out, 0, 1500, 0.4);
    },
  },
};

export function sound(name) {
  const { seconds, peak, wet, draw } = SOUNDS[name];
  const dry = silence(seconds);
  draw(dry);
  return wav(finish(wet > 0 ? room(dry, wet) : dry, peak));
}

export const SOUND_NAMES = Object.keys(SOUNDS);

function main() {
  const check = process.argv.includes("--check");
  mkdirSync(OUT, { recursive: true });
  const stale = [];
  for (const name of SOUND_NAMES) {
    const file = join(OUT, `${name}.wav`);
    const bytes = sound(name);
    if (!check) writeFileSync(file, bytes);
    else if (!same(file, bytes)) stale.push(name);
    if (!check) process.stdout.write(`${name}.wav  ${Math.round(bytes.length / 1024)} KB\n`);
  }
  if (stale.length === 0) return;
  process.stderr.write(
    `Not made by this script: ${stale.join(", ")}. Run node scripts/app-sounds.mjs.\n`,
  );
  process.exitCode = 1;
}

function same(file, bytes) {
  try {
    return readFileSync(file).equals(bytes);
  } catch {
    return false;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
