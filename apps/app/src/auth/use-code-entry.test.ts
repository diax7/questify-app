import { runHook } from "#src/testing/run-hook.ts";
import { MESSAGES } from "@questify/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SignInEvent, SignInState } from "#src/auth/sign-in-flow.ts";

const verifyCode = vi.fn<(deps: unknown, sent: { code: string }) => Promise<SignInEvent>>();
const resendCode = vi.fn<() => Promise<SignInEvent>>();
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("#src/account/device-label.ts", () => ({ deviceLabelOf: () => "phone" }));
vi.mock("#src/api/app-session.ts", () => ({ api: {} }));
vi.mock("#src/auth/sign-in-api.ts", () => ({ verifyCode, resendCode }));
vi.mock("#src/auth/suggest-name.ts", () => ({}));
vi.mock("#src/auth/use-terms.ts", () => ({}));
vi.mock("#src/help/device.ts", () => ({}));
vi.mock("#src/i18n/provider.tsx", () => ({}));

const { signInStep } = await import("#src/auth/sign-in-flow.ts");
const { useCodeEntry } = await import("#src/auth/use-sign-in.ts");

const problem = MESSAGES["signIn.offline"];
const wrong = (attemptsLeft: number): SignInEvent => ({
  type: "wrong_code",
  attemptsLeft,
  problem,
});

/** The code step as the page runs it: what the hook sends comes back as the next state. */
async function step() {
  let state: SignInState = {
    step: "code",
    channel: "phone",
    contact: "0500000001",
    challengeToken: "c1",
    expiresAt: 300_000,
    resendAt: 0,
    emailOfferAt: null,
    attemptsLeft: null,
    problem: null,
  };
  const dispatch = (event: SignInEvent) => {
    state = signInStep(state, event);
  };
  const page = await runHook(() => useCodeEntry({ state, dispatch, terms: {} as never }, "en"));
  const type = async (text: string) => {
    await page.does(() => page.now().type(text));
    await page.draws();
  };
  return { page, type };
}

beforeEach(() => {
  verifyCode.mockReset();
  resendCode.mockReset();
});

describe("the six digits", () => {
  it("go out by themselves once, and are not sent again when they were not right", async () => {
    verifyCode.mockResolvedValue(wrong(2));
    const { page, type } = await step();
    await type("123456");
    expect(verifyCode.mock.calls.map(([, sent]) => sent.code)).toEqual(["123456"]);
    // They stand there to be typed over, with what was said about them, and there is nothing to confirm.
    expect(page.now()).toMatchObject({ digits: "123456", stands: true, over: false });
    expect(page.now()).toMatchObject({ complete: false, lost: false });
  });

  it("are replaced by the next digit, which ends what was said, and the new code goes out too", async () => {
    verifyCode.mockResolvedValue(wrong(2));
    const { page, type } = await step();
    await type("123456");
    await type("1234569");
    expect(page.now()).toMatchObject({ digits: "9", stands: false, complete: false, over: true });
    await type("987654");
    expect(verifyCode.mock.calls.map(([, sent]) => sent.code)).toEqual(["123456", "987654"]);
    expect(page.now()).toMatchObject({ digits: "987654", stands: true, over: false });
  });

  it("are not sent again when the same wrong code is typed anew", async () => {
    verifyCode.mockResolvedValue(wrong(2));
    const { page, type } = await step();
    await type("123456");
    await type("1");
    expect(page.now()).toMatchObject({ digits: "1", over: true });
    await type("123456");
    expect(page.now()).toMatchObject({ stands: true, complete: false, over: false });
    expect(verifyCode).toHaveBeenCalledTimes(1);
  });

  it("stay as they are and may be sent again when the answer got lost", async () => {
    verifyCode.mockResolvedValue({ type: "refused", problem });
    const { page, type } = await step();
    await type("123456");
    expect(page.now()).toMatchObject({ digits: "123456", stands: false, lost: true });
    await page.does(() => page.now().confirm());
    expect(verifyCode).toHaveBeenCalledTimes(2);
    // Other digits go by themselves again, so there is nothing to confirm while they are typed.
    await type("12345");
    expect(page.now()).toMatchObject({ lost: false, over: true });
  });

  it("make room for a new code, which goes out by itself again", async () => {
    verifyCode.mockResolvedValue(wrong(2));
    const times = { now: 0, expiresInSeconds: 300, resendAfterSeconds: 0 };
    resendCode.mockResolvedValue({ type: "resent", ...times });
    const { page, type } = await step();
    await type("123456");
    await page.does(() => page.now().resend());
    await page.draws();
    expect(page.now()).toMatchObject({ digits: "", stands: false, over: false });
    await type("123456");
    expect(verifyCode).toHaveBeenCalledTimes(2);
  });
});
