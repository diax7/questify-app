/** A phone says nothing without a native module of its own; there the app's calls tell (`reach.ts`). */
export const onNetwork =
  (_listener: (there: boolean) => void): (() => void) =>
  () =>
    undefined;
