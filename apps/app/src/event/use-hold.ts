import {
  createContext,
  useContext,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import { useWindowDimensions, type ScrollView, type View } from "react-native";
import { pageHold, type Box, type Hold } from "#src/event/hold.ts";

/** Outside the town's page nothing holds: parts come and go where they stand. */
const NOTHING_HOLDS: Hold = {
  whenStill: (then) => {
    then();
    return () => undefined;
  },
  wayFor: () => "glides",
  shift: () => undefined,
};

const HoldContext = createContext<Hold>(NOTHING_HOLDS);
export const HoldProvider = HoldContext.Provider;
export const useHold = (): Hold => useContext(HoldContext);

/** Where a part stands at this moment, read before the screen is drawn; null while it is not there. */
export function boxOf(part: ComponentRef<typeof View> | null): Box | null {
  if (part === null) return null;
  const { top, height } = part.getBoundingClientRect();
  return { top, height };
}

/** The hold of a page that scrolls, from this place on, and what its `ScrollView` has to tell it. */
export function usePageHold(from: number) {
  const page: RefObject<ScrollView | null> = useRef<ScrollView>(null);
  const { height: seen } = useWindowDimensions();
  const place = useRef({ seen, from });
  place.current = { seen, from };
  const [hold] = useState(() =>
    pageHold(
      () => place.current,
      (y) => page.current?.scrollTo({ y, animated: false }),
    ),
  );
  const [tells] = useState(() => ({
    onTouchStart: () => hold.touch(true),
    onTouchEnd: () => hold.touch(false),
    onTouchCancel: () => hold.touch(false),
    onScrollBeginDrag: () => hold.drag(true),
    onScrollEndDrag: () => hold.drag(false),
  }));
  return { page, hold, tells };
}
