export type InterestChoiceProps = Readonly<{
  label: string;
  chosen: boolean;
  disabled: boolean;
  onPress: () => void;
}>;

/** How a choice looks, the same on a phone and in the browser. */
export const CHIP = {
  height: 44,
  sides: 12,
  gap: 6,
  radius: 22,
  line: 1.5,
  chosen: "#EDF0DE",
  resting: 0.5,
} as const;

/** Two and two, for two columns of one width; the last row of an odd number has one. */
export const inPairs = <T>(all: readonly T[]): readonly (readonly T[])[] =>
  all.flatMap((_, at) => (at % 2 === 0 ? [all.slice(at, at + 2)] : []));
