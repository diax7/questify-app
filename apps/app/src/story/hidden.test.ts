import { draw } from "#src/testing/draw.ts";
import { createElement as h } from "react";
import { Animated } from "react-native";
import { describe, expect, it } from "vitest";
import { Finish } from "#src/story/Finish.tsx";
import { nightStage } from "#src/story/night-stage.ts";
import { PostedPicture } from "#src/story/PostedPicture.tsx";

const STAGE = nightStage({ width: 390, height: 844 });
const VIEW = { x: 0, y: 0, scale: 1 };

const picture = (shown: boolean): string =>
  draw(
    h(PostedPicture, {
      parts: [],
      lies: { x: 0, y: 0, width: 200, height: 355 },
      corner: 8,
      shown,
      said: "Najd Meetup. Rank 2",
      head: null,
      card: null,
    }),
  );

describe("the night of a story, for a screen reader", () => {
  it("does not tell the end before the picture is there", () => {
    const said = /<[^>]*aria-label="Najd Meetup\. Rank 2"[^>]*>/u;
    expect(said.exec(picture(false))?.[0]).toContain('aria-hidden="true"');
    expect(said.exec(picture(true))?.[0]).not.toContain('aria-hidden="true"');
  });

  it("is a painting, and hidden with everything that lies on it", () => {
    const night = draw(
      h(Finish, {
        stage: STAGE,
        views: [VIEW, VIEW],
        at: new Animated.Value(0),
        children: "Lanterns: 7",
      }),
    );
    expect(/<[^>]*aria-hidden="true"[^>]*>(?=.*Lanterns: 7)/su.test(night)).toBe(true);
  });
});
