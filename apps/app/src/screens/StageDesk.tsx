import { EXPEDITION as c } from "@questify/shared";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import { NightBar } from "#src/components/NightBar.tsx";
import { useBottomEdge } from "#src/components/PageBody.tsx";
import type { Back } from "#src/components/PageHeader.tsx";
import { pullControl } from "#src/components/pull-control.tsx";
import { SignalFrame } from "#src/components/SignalStrip.tsx";
import { PAGE } from "#src/event/stage.ts";
import { deskRoom, type StageRoom } from "#src/screens/stage-room.ts";
import { COLUMN, LAP, StageHall, StageHead, WIDEST_STAGE } from "#src/screens/StagePage.tsx";

/** The stage of such a page in this window. */
export const useDeskRoom = (): StageRoom => deskRoom(useWindowDimensions(), WIDEST_STAGE, LAP);

/** How wide the rows are in front of it. */
export const useDeskColumn = (): number => Math.min(useWindowDimensions().width, COLUMN) - 2 * PAGE;

/**
 * A page on which the stage stays in sight: a dark header, the stage, and in front of it a sheet of paper with a line that
 * stays (`top`) and what goes on under it. `bar` may come up from the bottom, over the last `room` points of the page.
 */
export function StageDesk({
  title,
  back,
  room,
  stage,
  top,
  pull,
  bar,
  kept,
  children,
}: Readonly<{
  title: string;
  back: Back;
  room: StageRoom;
  stage: ReactNode;
  top: ReactNode;
  pull?: Pull | undefined;
  bar?: ReactNode;
  /** The height that is kept free for the bar at the end of the rows. */
  kept: number;
  children: ReactNode;
}>) {
  const edge = useBottomEdge();
  return (
    <View style={s.page}>
      <NightBar />
      <SignalFrame>
        <StageHead head={{ title, back }} />
        <StageHall width={room.width}>{stage}</StageHall>
        <View style={s.paper}>
          <View style={[s.column, s.top]}>{top}</View>
          <ScrollView
            style={s.fill}
            contentContainerStyle={[s.column, s.rows, { paddingBottom: kept + edge }]}
            {...pullControl(pull)}
          >
            {children}
          </ScrollView>
          {bar}
        </View>
      </SignalFrame>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.paper },
  fill: { flex: 1 },
  paper: {
    flex: 1,
    marginTop: -LAP,
    borderTopStartRadius: LAP,
    borderTopEndRadius: LAP,
    backgroundColor: c.paper,
    overflow: "hidden",
  },
  column: { width: "100%", maxWidth: COLUMN, alignSelf: "center", paddingHorizontal: PAGE },
  top: { paddingTop: 14, paddingBottom: 10 },
  rows: { paddingTop: 2 },
});
