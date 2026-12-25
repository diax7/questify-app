/** What a scanner shows now. */
export type CameraState =
  /** The permission is being read, or the phone's own question is on the screen. */
  | "waiting"
  /** The person said no, and the phone can ask once more. */
  | "refused"
  /** Only the phone's settings can allow it now. */
  | "blocked"
  /** Allowed, but it did not start: another app may hold it. */
  | "broken"
  | "live"
  /** Allowed and off: the screen is not in front, or it has nothing to read. */
  | "resting";

export type CameraFacts = Readonly<{
  /** `null` until it has been read, and for good in an old browser that cannot say. */
  permission: Readonly<{ granted: boolean; canAskAgain: boolean; status: string }> | null;
  /** The phone's question has been answered, or put away, since this screen opened. */
  asked: boolean;
  broken: boolean;
  running: boolean;
}>;

const notAllowed = ({ permission, asked }: CameraFacts): CameraState => {
  // Firefox answers "undetermined" even after a no: once asked, that is a refusal and never a wait without an end.
  const unknown = permission === null || permission.status === "undetermined";
  if (unknown && !asked) return "waiting";
  return permission?.canAskAgain === false ? "blocked" : "refused";
};

export function cameraState(facts: CameraFacts): CameraState {
  if (facts.permission?.granted !== true) return notAllowed(facts);
  if (facts.broken) return "broken";
  return facts.running ? "live" : "resting";
}
