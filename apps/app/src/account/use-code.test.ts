import { runHook } from "#src/testing/run-hook.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";

const verify = vi.fn<(code: string, challengeToken: string) => Promise<boolean>>();
const resend = vi.fn<() => Promise<void>>();
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("#src/account/device-label.ts", () => ({ deviceLabelOf: () => "phone" }));
vi.mock("#src/api/app-session.ts", () => ({ api: {} }));
vi.mock("#src/auth/sign-in-api.ts", () => ({}));
vi.mock("#src/auth/suggest-name.ts", () => ({}));
vi.mock("#src/auth/use-terms.ts", () => ({}));
vi.mock("#src/help/device.ts", () => ({}));
vi.mock("#src/i18n/provider.tsx", () => ({}));

const { useCode } = await import("#src/account/use-code.ts");

/** The code step of an account page: a code is on its way, and each answer counts as something that came back. */
async function step() {
  const page = await runHook(() =>
    useCode({
      sent: { challengeToken: "c1", resendAt: 0 },
      tried: verify.mock.calls.length > 0,
      verify,
      resend,
    }),
  );
  const type = async (text: string) => {
    await page.does(() => page.now().type(text));
    await page.draws();
  };
  return { page, type };
}

beforeEach(() => {
  verify.mockReset();
  resend.mockReset();
});

describe("the code that proves the account is yours", () => {
  it("goes out with its last digit, and again once a wrong one was typed over", async () => {
    verify.mockResolvedValue(true);
    const { page, type } = await step();
    await type("123456");
    expect(page.now()).toMatchObject({ stands: true, over: false, lost: false });
    await type("1234569");
    expect(page.now()).toMatchObject({ digits: "9", stands: false, over: true });
    await type("987654");
    expect(verify.mock.calls).toEqual([
      ["123456", "c1"],
      ["987654", "c1"],
    ]);
  });

  it("does not go out again when the same wrong code is typed anew", async () => {
    verify.mockResolvedValue(true);
    const { page, type } = await step();
    await type("123456");
    await type("1");
    await type("123456");
    expect(verify).toHaveBeenCalledTimes(1);
    expect(page.now()).toMatchObject({ stands: true, over: false, lost: false });
  });

  it("stays to be confirmed when its answer got lost", async () => {
    verify.mockResolvedValue(false);
    const { page, type } = await step();
    await type("123456");
    expect(page.now()).toMatchObject({ digits: "123456", stands: false, lost: true });
    await page.does(() => page.now().confirm());
    expect(verify).toHaveBeenCalledTimes(2);
  });
});
