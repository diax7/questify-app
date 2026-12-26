import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { STATUS_ROOM } from "#src/games/GameStatus.tsx";

/** What a board may fill. */
export type Room = Readonly<{ width: number; height: number }>;

/**
 * Gives a board the room that is left under the header and its own line of facts. A board is always drawn as large as
 * fits there, so nothing scrolls away under a finger that plays.
 */
export function BoardRoom({ children }: Readonly<{ children: (room: Room) => ReactNode }>) {
  const [room, setRoom] = useState<Room | null>(null);
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) =>
        setRoom({ width: layout.width, height: layout.height - STATUS_ROOM })
      }
      style={s.room}
    >
      {room === null ? null : children(room)}
    </View>
  );
}

/** A board that keeps its shape stands in the middle of the room it cannot fill: on a tall phone there is much under it. */
export const InRoom = ({ children }: Readonly<{ children: ReactNode }>) => (
  <View style={s.middle}>{children}</View>
);

const s = StyleSheet.create({ room: { flex: 1 }, middle: { flex: 1, justifyContent: "center" } });
