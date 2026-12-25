import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useEvent } from "#src/event/EventContext.tsx";
import { PrizePicture } from "#src/souk/PrizePicture.tsx";
import type { Prize } from "#src/souk/shelves.ts";

const RIM = 2;

/** How much of its light a prize has: all of it when it can be had, a little less when it cannot, none when it is gone. */
const shadeOf = ({ glows, mine, gone }: Prize): number => (glows || mine ? 0 : gone ? 0.64 : 0.24);

/** A prize in its frame of wood; gold, with light around it, once the player can have it. */
export function Framed({
  prize,
  width,
  height,
  lifted = false,
  children,
}: Readonly<{
  prize: Prize;
  width: number;
  height: number;
  /** A finger is on it. */
  lifted?: boolean;
  /** What hangs on the frame. */
  children?: ReactNode;
}>) {
  const { eventId } = useEvent();
  const { reward, glows, gone } = prize;
  return (
    <View
      style={[s.frame, glows && s.bright, gone && s.dull, { width, height }, lifted && s.lifted]}
    >
      <PrizePicture
        eventId={eventId}
        prize={reward}
        width={width - RIM * 2}
        height={height - RIM * 2}
      />
      <View style={[s.shade, { opacity: shadeOf(prize) }]} />
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  frame: {
    overflow: "hidden",
    borderRadius: 12,
    borderWidth: RIM,
    borderColor: "#A97C46",
    backgroundColor: c.coffee,
    boxShadow: "0 6px 12px #120803A6",
  },
  bright: { borderColor: c.gleam, boxShadow: "0 6px 12px #120803A6, 0 0 16px #F6C25B59" },
  dull: { borderColor: "#6B4A29" },
  lifted: { transform: [{ translateY: -4 }] },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: "#170C04" },
});
