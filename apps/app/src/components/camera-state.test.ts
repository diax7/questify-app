import { describe, expect, it } from "vitest";
import { cameraState, type CameraFacts, type CameraState } from "#src/components/camera-state.ts";

type Permission = CameraFacts["permission"];
const never: Permission = { granted: false, canAskAgain: true, status: "undetermined" };
const no: Permission = { granted: false, canAskAgain: true, status: "denied" };
const forGood: Permission = { granted: false, canAskAgain: false, status: "denied" };
const yes: Permission = { granted: true, canAskAgain: true, status: "granted" };

const facts = (permission: Permission, more: Partial<CameraFacts> = {}): CameraFacts => ({
  permission,
  asked: false,
  broken: false,
  running: true,
  ...more,
});

describe("what a scanner shows", () => {
  it.each<[string, CameraFacts, CameraState]>([
    ["the permission is still being read", facts(null), "waiting"],
    ["the phone's own question is open", facts(never), "waiting"],
    ["a browser that cannot say, after a no", facts(null, { asked: true }), "refused"],
    [
      "Firefox, which never tells a no from a new visitor",
      facts(never, { asked: true }),
      "refused",
    ],
    ["a no that may be asked again", facts(no), "refused"],
    ["a no that only the settings can change", facts(forGood), "blocked"],
    ["allowed", facts(yes), "live"],
    ["allowed, but another screen is in front", facts(yes, { running: false }), "resting"],
    ["allowed, but it did not start", facts(yes, { broken: true }), "broken"],
    ["a camera that did not start says nothing about a no", facts(no, { broken: true }), "refused"],
  ])("%s", (_name, given, state) => {
    expect(cameraState(given)).toBe(state);
  });
});
