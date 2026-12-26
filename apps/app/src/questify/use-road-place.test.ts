import type { ScrollView } from "react-native";
import { expect, it, vi } from "vitest";
import { useRoadPlace } from "#src/questify/use-road-place.ts";
import { runHook } from "#src/testing/run-hook.ts";

vi.mock("react-native", () => ({ useWindowDimensions: () => ({ width: 390, height: 844 }) }));
vi.mock("#src/motion/settings.ts", () => ({ useReduceMotion: () => false }));

type Laid = Parameters<ReturnType<typeof useRoadPlace>["onLayout"]>[0];
const laid = (height: number) => ({ nativeEvent: { layout: { height } } }) as Laid;
const aPage = () => {
  const scrollTo = vi.fn<(to: { y: number; animated: boolean }) => void>();
  return { scrollTo, page: { scrollTo } as unknown as ScrollView };
};

it("puts each road at the player's post as it appears, also the one that takes the outline's place", async () => {
  const hook = await runHook(() => useRoadPlace(30, 4));
  await hook.does(() => hook.now().onLayout(laid(600)));
  const { own } = hook.now();
  expect(own).toBeGreaterThan(0);
  const [outline, road] = [aPage(), aPage()];
  await hook.does(() => hook.now().scroll(outline.page));
  expect(outline.scrollTo).toHaveBeenLastCalledWith({ y: own, animated: false });
  // The answer is here: the same height, another page.
  await hook.does(() => {
    hook.now().scroll(null);
    hook.now().scroll(road.page);
  });
  expect(road.scrollTo).toHaveBeenLastCalledWith({ y: own, animated: false });
  await hook.leaves();
});
