import { FRAME, type SceneRoom } from "#src/components/arrival-room.ts";
import { turningPoint } from "#src/motion/turning-point.ts";

/** Width over height of the two pictures of the gate, closed and open. */
export const GATE_ASPECT = 640 / 430;
/** Where the way in is on both pictures: what grows around it seems to come nearer. */
export const DOORWAY = turningPoint("50.5%", "64%");

export type GateRoom = Readonly<{
  scene: Readonly<{ width: number; height: number }>;
  width: number;
  height: number;
  /** From the scene's top left: the picture never mirrors. */
  x: number;
  y: number;
}>;

/**
 * The gate stands on the lower edge of its scene, as large as the room under the top line and the window allow, or
 * smaller where it stands further away.
 */
export function gateIn(room: SceneRoom): GateRoom {
  const { wide, clear, share } = room;
  const scene = wide
    ? { width: room.width - 2 * FRAME, height: room.height - 2 * FRAME }
    : { width: room.width, height: room.height };
  const widest = wide ? Math.min(480, scene.width * 0.88) : scene.width * 0.82;
  const width = Math.round(Math.min(widest, (scene.height - clear) * GATE_ASPECT) * share);
  const height = Math.round(width / GATE_ASPECT);
  return {
    scene,
    width,
    height,
    x: Math.round((scene.width - width) / 2),
    // Beside a page it stands a little under the middle, and lower where lanterns hang over it.
    y: wide
      ? Math.round((scene.height - height) * (share < 1 ? 0.68 : 0.56))
      : scene.height - height,
  };
}
