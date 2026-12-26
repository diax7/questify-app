import { expect, it } from "vitest";
import { allLand } from "#src/motion/all-land.ts";

type Ends = (result: { finished: boolean }) => void;

function motion() {
  const parts = [0.6, 0, 0].map((at) => ({
    at,
    setValue(to: number) {
      this.at = to;
    },
  }));
  const listeners: Ends[] = [];
  let stopped = 0;
  const run = {
    start: (ends?: Ends) => void (ends && listeners.push(ends)),
    stop: () => void (stopped += 1),
  };
  const end = allLand(run, parts);
  const told: Ends = (result) => listeners.forEach((ends) => ends(result));
  return { end, told, places: () => parts.map(({ at }) => at), stops: () => stopped };
}

it("puts every part in its place when one of them is replaced on the way and stops the others", () => {
  const { told, places } = motion();
  told({ finished: false });
  expect(places()).toEqual([1, 1, 1]);
});

it("leaves the parts to the motion as long as nothing stops it", () => {
  const { told, places } = motion();
  expect(places()).toEqual([0.6, 0, 0]);
  told({ finished: true });
  expect(places()).toEqual([0.6, 0, 0]);
});

it("has everything there when the page is left meanwhile", () => {
  const { end, places, stops } = motion();
  end();
  expect([stops(), places()]).toEqual([1, [1, 1, 1]]);
});
