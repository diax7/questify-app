import { EXPEDITION as c } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { Animated, StyleSheet } from "react-native";
import type { ArtName } from "#src/art/registry.ts";
import { Enter } from "#src/motion/Enter.tsx";
import { beat, nativeDriver } from "#src/motion/timing.ts";
import { useAfter } from "#src/motion/use-after.ts";
import { usePresence } from "#src/motion/use-presence.ts";
import { Drawing } from "#src/story/Drawing.tsx";
import { Landing } from "#src/story/Landing.tsx";
import type { DrawnText } from "#src/story/picture.ts";
import type { Scene } from "#src/story/scene.ts";
import { Rising, SkyLights } from "#src/story/SkyLights.tsx";
import type { StoryPage } from "#src/story/story-pages.ts";
import type { StoryScenes } from "#src/story/story-scenes.ts";
import type { Came } from "#src/story/winners.ts";

/** A part of the sky that comes with its page and goes with it. */
function Layer({
  when,
  rise = beat.arrive,
  children,
}: Readonly<{ when: boolean; rise?: number; children: ReactNode }>) {
  const { drawn, value } = usePresence(when, { rise, native: nativeDriver });
  return drawn ? (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: value }]}>{children}</Animated.View>
  ) : null;
}

type Part = Readonly<{
  scene: Scene;
  /** How many points a unit of the painting is. */
  unit: number;
  /** The page is open for the first time: it happens now. Later everything hangs there already. */
  first: boolean;
}>;

/** The lanterns, and the light behind what they lead to. */
function Lights({ scene, unit, first, lasts }: Part & Readonly<{ lasts: number }>) {
  const [plays] = useState(first);
  return <SkyLights scene={scene} unit={unit} up plays={plays} lasts={lasts} />;
}

/** A name of up to two lines under what hangs in the middle. */
function named(name: string, { point, middle, under }: Scene, scale: number): DrawnText {
  const [width, line] = [under.wide * point, 22 * scale * point];
  return {
    kind: "text",
    text: name,
    x: middle.x - width / 2,
    y: middle.y + middle.size / 2 + 4 * point,
    width,
    height: 2 * line,
    font: "label",
    size: 16 * scale * point,
    line,
    lines: 2,
    color: c.cream,
    stands: "top",
  };
}

/** The seal of a quest, and its name. */
export type Seal = Readonly<{ art: ArtName; name: string }>;

/** What the trail ends at: the seal of the evening's last quest, or the last lantern itself, large and near. */
function Ending({
  scene,
  unit,
  first,
  seal,
  scale,
}: Part & Readonly<{ seal: Seal | null; scale: number }>) {
  const [plays] = useState(first);
  // The first lantern has gone all the way up by then.
  const due = useAfter(plays, beat.press + beat.dusk);
  const [landed, setLanded] = useState(!plays);
  const { lead, middle } = scene;
  if (lead !== null)
    return <Rising light={lead} shine={0.8} unit={unit} up plays={plays} lasts={beat.dusk} />;
  if (seal === null) return null;
  return (
    <>
      {due || !plays ? (
        <Landing
          art={seal.art}
          number={null}
          spot={middle}
          unit={unit}
          plays={plays}
          quiet
          onLand={() => setLanded(true)}
        />
      ) : null}
      <Enter when={landed} style={StyleSheet.absoluteFill}>
        <Drawing unit={unit} parts={[named(seal.name, scene, scale)]} />
      </Enter>
    </>
  );
}

/** The place the player reached, or that the results are still to come. */
function Reached({
  scene: { middle: spot },
  unit,
  first,
  place: { middle, art, number },
  onLand,
}: Part & Readonly<{ place: Came; onLand: () => void }>) {
  const [plays] = useState(first);
  // For a medal the lanterns find their places in the arch before.
  const due = useAfter(plays, middle === "medal" ? beat.turn + beat.reveal : beat.reveal);
  const there = due || !plays;
  const what = { art, number, spot, unit };
  if (middle === "time")
    return (
      <Enter when={there} style={StyleSheet.absoluteFill}>
        <Landing {...what} plays={false} />
      </Enter>
    );
  return there ? <Landing {...what} plays={plays} onLand={onLand} /> : null;
}

type At = Pick<Part, "unit" | "first">;

/** The trail, which stays where it leads to the place as well, and on its own page what it ends at. */
function Trail({
  scene,
  when,
  stays,
  seal,
  scale,
  ...at
}: At &
  Readonly<{ scene: Scene; when: boolean; stays: boolean; seal: Seal | null; scale: number }>) {
  return (
    <>
      <Layer when={when || stays}>
        <Lights scene={scene} lasts={beat.dusk} {...at} />
      </Layer>
      <Layer when={when}>
        <Ending scene={scene} seal={seal} scale={scale} {...at} />
      </Layer>
    </>
  );
}

/** What the player reached: at the end of the trail, or in lights of its own. */
function Goal({
  scene,
  when,
  own,
  place,
  onLand,
  ...at
}: At & Readonly<{ scene: Scene; when: boolean; own: boolean; place: Came; onLand: () => void }>) {
  return (
    <>
      {own ? (
        // The lanterns of an arch hang where those of the trail were, which fade away under them.
        <Layer when={when} rise={0}>
          <Lights scene={scene} lasts={beat.turn} {...at} />
        </Layer>
      ) : null}
      <Layer when={when}>
        <Reached scene={scene} place={place} onLand={onLand} {...at} />
      </Layer>
    </>
  );
}

/**
 * The sky of a story: the trail of the player's own evening, up to the seal of its last quest and then to the place they
 * reached. Only a medal has an arch, which their lanterns leave the trail for. It lies in `Finish`.
 */
export function StorySky({
  page,
  scenes: { lanterns, place: reached },
  place,
  seal,
  scale,
  onLand,
  ...at
}: At &
  Readonly<{
    page: StoryPage;
    scenes: StoryScenes;
    place: Came | null;
    /** The last quest of the evening; null while nobody knows it. */
    seal: Seal | null;
    /** How much larger words are. */
    scale: number;
    onLand: () => void;
  }>) {
  const there = page === "place";
  const own = lanterns === null || place?.middle === "medal";
  return (
    <>
      {lanterns === null ? null : (
        <Trail
          scene={lanterns}
          when={page === "lanterns"}
          stays={there && !own}
          seal={seal}
          scale={scale}
          {...at}
        />
      )}
      {reached === null || place === null ? null : (
        <Goal scene={reached} when={there} own={own} place={place} onLand={onLand} {...at} />
      )}
    </>
  );
}
