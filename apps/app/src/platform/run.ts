/**
 * Whether this run of the app goes on from the one before. The app restarts itself to change the language, and to the
 * person that is no new launch: they are still in the middle of what they came for.
 */
let goesOn = false;

export const runGoesOn = (): boolean => goesOn;

export const goOnFromLastRun = (): void => {
  goesOn = true;
};
