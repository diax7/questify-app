import { memo } from "react";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import type { StateAction } from "#src/components/StateView.tsx";
import { NextStop } from "#src/trail/NextStop.tsx";
import { At, Scene } from "#src/trail/Scene.tsx";
import { StageSign } from "#src/trail/StageSign.tsx";
import { Stones } from "#src/trail/Stones.tsx";
import { Stop } from "#src/trail/Stop.tsx";
import { TrailEnd } from "#src/trail/TrailEnd.tsx";
import type { TrailItem } from "#src/trail/trail-items.ts";
import { changes } from "#src/trail/trail-light.ts";
import type { Playing } from "#src/trail/trail-moment.ts";

/** What every row of a trail is drawn with. */
export type RowWays = Readonly<{
  /** Of the road's column. */
  width: number;
  /** The phone's text size, 1 to 1.4. */
  words: number;
  /** Every quest is finished: the gate stands open, and `way` leads on from there. */
  open: boolean;
  way: StateAction | undefined;
  onOpen: (questId: string) => void;
  onFold: (stageId: string) => void;
}>;

type Props = RowWays &
  Readonly<{
    item: TrailItem;
    /** What stands beside the road here, where there is room for it. */
    beside: ArtName | undefined;
    playing: Playing | undefined;
  }>;

const BESIDE = 112;

/** On a wide screen things of the oasis stand beside the road, away from the side its stop is on. */
function Beside({ item, art, width }: Readonly<{ item: TrailItem; art: ArtName; width: number }>) {
  if (item.kind !== "stop") return null;
  const y = (item.row.height - BESIDE) / 2;
  const x = item.row.turn < 2 ? width + 20 : -20 - BESIDE;
  return (
    <At box={{ x, y, width: BESIDE, height: BESIDE }}>
      <Art name={art} size={BESIDE} style={DUSK} />
    </At>
  );
}
const DUSK = { opacity: 0.62 };

/** What stands in the row. `playing` is given only when it changes now. */
function What({ item, playing, open, way, onOpen, onFold, width, words }: Omit<Props, "beside">) {
  if (item.kind === "end") {
    const { height } = item.row;
    return <TrailEnd width={width} height={height} open={open} way={way} playing={playing} />;
  }
  if (item.kind === "stage") {
    const { id, view, sponsor } = item;
    const { height, stage } = item.row;
    return (
      <StageSign
        view={view}
        folded={stage.folded}
        sponsor={sponsor}
        width={width}
        height={height}
        playing={playing}
        onFold={() => onFold(id)}
      />
    );
  }
  const { row, view, sponsor } = item;
  const shared = { row, view, sponsor, width, words, playing, onOpen };
  return row.next ? <NextStop {...shared} /> : <Stop {...shared} />;
}

/** One row of the trail: its part of the road, and what stands on it. */
export const RoadRow = memo(function RoadRow({ beside, ...props }: Props) {
  const { item, width, playing } = props;
  const own = playing !== undefined && changes(item, playing) ? playing : undefined;
  return (
    <Scene width={width} height={item.row.height}>
      <Stones stones={item.stones} playing={playing} />
      {beside === undefined ? null : <Beside item={item} art={beside} width={width} />}
      <What {...props} playing={own} />
    </Scene>
  );
});
