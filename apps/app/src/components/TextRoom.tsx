import { createContext, useContext, type ReactNode } from "react";
import { useWindowDimensions } from "react-native";

const RoomContext = createContext(2);

/** How many times its own size a text may take when the phone's setting asks for larger words. */
export const useTextRoom = (): number => useContext(RoomContext);

/** How many times its own size a text is drawn here now: what the phone's setting asks for, as far as there is room. */
export function useWordScale(): number {
  return Math.min(useTextRoom(), Math.max(1, useWindowDimensions().fontScale));
}

/** From here on words are so large that what stood beside them moves under them. */
export const LARGE_WORDS = 1.3;

/** Narrower than this, counted in words of the usual size, a row has no room for an amount beside its name. */
const ROOM_FOR_BOTH = 220;

/** Whether an amount stands at the end of a row, or under its words: on a small phone with large words. */
export const useRoomBeside = (): boolean =>
  useWindowDimensions().width / useWordScale() >= ROOM_FOR_BOTH;

/** A page has room for words of twice their size. A drawn scene, in which every part has its place, says how much it has. */
export function TextRoom({ most, children }: Readonly<{ most: number; children?: ReactNode }>) {
  return <RoomContext.Provider value={most}>{children}</RoomContext.Provider>;
}
