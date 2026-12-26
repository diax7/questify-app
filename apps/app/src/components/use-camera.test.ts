import { screen } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { useCallback, useState } from "react";
import { Linking } from "react-native";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCamera } from "#src/components/use-camera.ts";

type Answer = Readonly<{ granted: boolean; canAskAgain: boolean; status: string }>;
const NEVER: Answer = { granted: false, canAskAgain: true, status: "undetermined" };
const NO: Answer = { granted: false, canAskAgain: true, status: "denied" };
const FOR_GOOD: Answer = { granted: false, canAskAgain: false, status: "denied" };
const YES: Answer = { granted: true, canAskAgain: true, status: "granted" };

/** What the phone holds about the camera, and how the person answers its question. */
const phone = vi.hoisted(() => ({
  holds: undefined as Answer | Error | undefined,
  answers: [] as Answer[],
  asked: 0,
}));

const said = (): Promise<Answer> => {
  const { holds } = phone;
  return holds instanceof Error || holds === undefined
    ? Promise.reject(holds)
    : Promise.resolve(holds);
};
const answered = (): Promise<Answer> => {
  phone.asked += 1;
  phone.holds = phone.answers.shift() ?? NO;
  return said();
};
/** As the package does it: each answer is kept, and handed on. */
function useCameraPermissions() {
  const [held, setHeld] = useState<Answer | null>(null);
  const keep = async (from: () => Promise<Answer>) => {
    const answer = await from();
    setHeld(answer);
    return answer;
  };
  const request = useCallback(() => keep(answered), []);
  const read = useCallback(() => keep(said), []);
  return [held, request, read] as const;
}
vi.mock("expo-camera", () => ({ useCameraPermissions }));

const open = (holds: Answer | Error, ...answers: Answer[]) => {
  phone.holds = holds;
  phone.answers = answers;
  phone.asked = 0;
};
beforeEach(() => {
  screen.shown();
  screen.back();
  vi.clearAllMocks();
});

describe("the question about the camera", () => {
  it("is the phone's own, at once, on a phone that was never asked", async () => {
    open(NEVER, YES);
    const camera = await runHook(() => useCamera());
    expect(phone.asked).toBe(1);
    expect(camera.now().state).toBe("live");
  });

  it("is not opened where the camera was refused before: the card asks first", async () => {
    open(NO, YES);
    const camera = await runHook(() => useCamera());
    expect(phone.asked).toBe(0);
    expect(camera.now().state).toBe("refused");
    await camera.does(() => camera.now().act());
    expect(phone.asked).toBe(1);
    expect(camera.now().state).toBe("live");
  });

  it("counts each no to a person who asked for it, and not the first one of all", async () => {
    open(NEVER, NO, NO, NO, YES);
    const camera = await runHook(() => useCamera());
    expect(camera.now()).toMatchObject({ state: "refused", noes: 0 });
    await camera.does(() => camera.now().act());
    expect(camera.now()).toMatchObject({ state: "refused", noes: 1 });
    await camera.does(() => camera.now().act());
    expect(camera.now()).toMatchObject({ state: "refused", noes: 2 });
    await camera.does(() => camera.now().act());
    expect(camera.now()).toMatchObject({ state: "live", noes: 2 });
  });

  it("comes once in a visit, even in a browser that forgets every answer", async () => {
    open(NEVER, NEVER);
    const camera = await runHook(() => useCamera());
    expect(camera.now().state).toBe("refused");
    await camera.does(() => screen.away());
    await camera.does(() => screen.back());
    expect(phone.asked).toBe(1);
  });

  it("is simply asked in a browser that cannot say what is allowed", async () => {
    open(new Error("no permissions API"), YES);
    const camera = await runHook(() => useCamera());
    expect(phone.asked).toBe(1);
    expect(camera.now().state).toBe("live");
  });

  it("waits until there is something to scan", async () => {
    open(NEVER, YES);
    const camera = await runHook(() => useCamera(false));
    expect(phone.asked).toBe(0);
    expect(camera.now().state).toBe("waiting");
  });
});

describe("a camera that only the settings can allow", () => {
  it("opens them, and starts when the person comes back with a yes", async () => {
    open(FOR_GOOD);
    const camera = await runHook(() => useCamera());
    expect(camera.now().state).toBe("blocked");
    await camera.does(() => camera.now().act());
    expect(Linking.openSettings).toHaveBeenCalledTimes(1);
    await camera.does(() => screen.away());
    phone.holds = YES;
    await camera.does(() => screen.back());
    expect(camera.now().state).toBe("live");
    expect(phone.asked).toBe(0);
  });
});

describe("a camera that runs", () => {
  it("rests while another screen covers it or the app is away", async () => {
    open(YES);
    const camera = await runHook(() => useCamera());
    await camera.does(() => screen.covered());
    expect(camera.now().state).toBe("resting");
    await camera.does(() => screen.shown());
    await camera.does(() => screen.away());
    expect(camera.now().state).toBe("resting");
    await camera.does(() => screen.back());
    expect(camera.now().state).toBe("live");
  });

  it("has a light that goes out when the screen is left", async () => {
    open(YES);
    const camera = await runHook(() => useCamera());
    expect(camera.now().light).toBe(false);
    await camera.does(() => camera.now().turnLight());
    expect(camera.now().light).toBe(true);
    await camera.does(() => screen.covered());
    expect(camera.now().light).toBeUndefined();
    await camera.does(() => screen.shown());
    expect(camera.now().light).toBe(false);
  });

  it("gets another chance after it did not start, by hand or on return", async () => {
    open(YES);
    const camera = await runHook(() => useCamera());
    await camera.does(() => camera.now().didNotStart());
    expect(camera.now()).toMatchObject({ state: "broken", light: undefined });
    await camera.does(() => camera.now().act());
    expect(camera.now().state).toBe("live");
    await camera.does(() => camera.now().didNotStart());
    await camera.does(() => screen.away());
    await camera.does(() => screen.back());
    expect(camera.now().state).toBe("live");
  });
});
