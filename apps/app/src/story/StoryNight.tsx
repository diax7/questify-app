import type { ReactNode } from "react";
import type { Animated } from "react-native";
import { TextureLayer } from "#src/components/Realm.tsx";
import { Finish } from "#src/story/Finish.tsx";
import type { View } from "#src/story/finish-view.ts";
import type { NightStage } from "#src/story/night-stage.ts";

/** The night of the story: the painting under its camera, and what hangs in its sky. */
export const StoryNight = ({
  stage,
  views,
  at,
  whole,
  sky,
  children,
}: Readonly<{
  stage: NightStage;
  views: readonly View[];
  at: Animated.Value;
  /** All of the painting is seen, as the picture at the end. */
  whole: boolean;
  /** What moves with the painting; nothing while there is no story yet. */
  sky?: ReactNode;
  /** What lies over the painting without moving with it. */
  children?: ReactNode;
}>) => (
  <>
    {stage.frame.framed ? <TextureLayer name="dusk" /> : null}
    <Finish stage={stage} views={views} at={at} whole={whole}>
      {sky}
    </Finish>
    {children}
  </>
);
