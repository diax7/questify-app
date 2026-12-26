/** The point something turns, grows or mirrors around, from its own top left. */
export type TurningPoint = [x: number | `${number}%`, y: number | `${number}%`, z: 0];

/**
 * A `transformOrigin` from numbers. Never as text: a phone reads "205.7px 80px" as 7 and 80 (React Native 0.86 knows only
 * whole numbers there), so the picture stands somewhere else on every screen whose width is no round number. A browser
 * reads it right, and so no check in a browser finds it.
 */
export const turningPoint = (x: TurningPoint[0], y: TurningPoint[1]): TurningPoint => [x, y, 0];
