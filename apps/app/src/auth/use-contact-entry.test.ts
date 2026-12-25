import { runHook } from "#src/testing/run-hook.ts";
import { MESSAGES } from "@questify/shared";
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CodeInput } from "#src/auth/sign-in-api.ts";
import type { SignInEvent, SignInState } from "#src/auth/sign-in-flow.ts";
import type { Terms } from "#src/auth/use-terms.ts";

const requestCode = vi.fn<(deps: unknown, input: CodeInput) => Promise<SignInEvent>>();
const nothing = () => null;
/** What the field was drawn with the last time. */
const field: { props: Readonly<Record<string, unknown>> } = { props: {} };
vi.mock("react-native", () => ({
  Platform: { OS: "web" },
  StyleSheet: { create: (styles: unknown) => styles },
  TextInput: (props: Readonly<Record<string, unknown>>) => {
    field.props = props;
    return null;
  },
}));
vi.mock("#src/account/device-label.ts", () => ({ deviceLabelOf: () => "phone" }));
vi.mock("#src/api/app-session.ts", () => ({ api: {} }));
vi.mock("#src/auth/Said.tsx", () => ({ Said: nothing }));
vi.mock("#src/auth/TermsLinks.tsx", () => ({ TermsAgain: nothing, TermsLinks: nothing }));
vi.mock("#src/auth/sign-in-api.ts", () => ({ requestCode }));
vi.mock("#src/auth/suggest-name.ts", () => ({}));
vi.mock("#src/auth/use-terms.ts", () => ({}));
vi.mock("#src/components/Controls.tsx", () => ({ Button: nothing }));
vi.mock("#src/help/device.ts", () => ({}));
vi.mock("#src/i18n/provider.tsx", () => ({
  useI18n: () => ({ t: (key: string) => key, language: "en" }),
}));
vi.mock("#src/theme/theme.tsx", () => ({
  useTheme: () => ({ theme: { colors: {} }, text: { label: {} } }),
}));

const { signInStep, startSignIn } = await import("#src/auth/sign-in-flow.ts");
const { useContactEntry } = await import("#src/auth/use-sign-in.ts");
const { ContactStep } = await import("#src/auth/ContactStep.tsx");

const VERSIONS = { terms: "0.1", privacy: "0.1" };
const EMAIL = "sara@lantern.test";
const START = Date.parse("2026-12-25T18:00:00Z");

const codeSent = (now: number, challengeToken: string): SignInEvent => ({
  type: "code_sent",
  contact: EMAIL,
  challengeToken,
  now,
  expiresInSeconds: 300,
  resendAfterSeconds: 60,
  emailFallbackAfterSeconds: null,
});

/** The first step as the page runs it: what the hook sends comes back as the next state. */
async function step({ failed = false } = {}) {
  let state: SignInState = signInStep(startSignIn(), { type: "channel_chosen", channel: "email" });
  const terms: { now: Terms } = {
    now: {
      failed,
      read: async () => true,
      ready: async () => VERSIONS,
      renew: () => undefined,
    } as unknown as Terms,
  };
  const dispatch = (event: SignInEvent) => {
    state = signInStep(state, event);
  };
  const page = await runHook(
    () => useContactEntry({ state, dispatch, terms: terms.now }, "en"),
    (entry) =>
      state.step === "contact"
        ? createElement(ContactStep, { entry, state, title: "Email" })
        : null,
  );
  const does = async (work: () => unknown) => {
    await page.does(work);
    await page.draws();
  };
  return {
    now: () => page.now(),
    state: () => state,
    type: (text: string) => does(() => page.now().type(text)),
    send: () => does(() => page.now().send()),
    says: (event: SignInEvent) => does(() => dispatch(event)),
    termsCome: () =>
      does(() => {
        terms.now = { ...terms.now, failed: false } as Terms;
      }),
  };
}

const asked = () => requestCode.mock.calls.map(([, input]) => input);

beforeEach(() => {
  vi.useFakeTimers({ now: START, toFake: ["Date"] });
  requestCode.mockReset();
  requestCode.mockImplementation(async () =>
    codeSent(Date.now(), `c${requestCode.mock.calls.length}`),
  );
});

describe("the terms", () => {
  it("are accepted by the button that says so, and not by a key of the keyboard", async () => {
    await step();
    expect(field.props["returnKeyType"]).toBe("done");
    expect(Object.keys(field.props).filter((name) => /submit|keypress/iu.test(name))).toEqual([]);
  });

  it("are not accepted while they are not on the page, whatever asks for the code", async () => {
    const page = await step({ failed: true });
    await page.type(EMAIL);
    await page.send();
    expect(requestCode).not.toHaveBeenCalled();
    expect(page.state().step).toBe("contact");
    await page.termsCome();
    await page.send();
    expect(asked()).toEqual([{ channel: "email", value: EMAIL, lang: "en", versions: VERSIONS }]);
  });
});

/** Up to the code, and back to the email that stands there still. */
async function cameBack() {
  const page = await step();
  await page.type(EMAIL);
  await page.send();
  expect(page.state()).toMatchObject({ step: "code", challengeToken: "c1" });
  await page.says({ type: "back" });
  expect(page.now().value).toBe(EMAIL);
  return page;
}

describe("a person who comes back from the code", () => {
  it("goes on with it in the minute in which the server sends no other", async () => {
    const page = await cameBack();
    vi.setSystemTime(START + 59_000);
    await page.send();
    expect(page.state()).toMatchObject({ step: "code", challengeToken: "c1" });
    expect(requestCode).toHaveBeenCalledTimes(1);
  });

  it("gets a new code after that, as the button says, and the earlier one ends", async () => {
    const page = await cameBack();
    vi.setSystemTime(START + 60_000);
    await page.send();
    expect(asked().at(-1)).toMatchObject({ value: EMAIL, previous: "c1" });
    expect(page.state()).toMatchObject({ step: "code", challengeToken: "c2" });
  });

  it("keeps the code they have when the server sends no other one now", async () => {
    const page = await cameBack();
    vi.setSystemTime(START + 90_000);
    const until = START + 1_890_000;
    requestCode.mockResolvedValue({ type: "asked_to_wait", until });
    await page.send();
    expect(page.state()).toMatchObject({ step: "code", challengeToken: "c1", resendAt: until });
    // Its minutes are over: only the wait is left.
    vi.setSystemTime(START + 300_000);
    await page.says({ type: "back" });
    await page.send();
    expect(page.state()).toMatchObject({ step: "contact", waitUntil: until });
    expect(page.now()).toMatchObject({ value: EMAIL, waits: 1590 });
  });

  it("is told from when to ask, when the code was over with its last try", async () => {
    const page = await step();
    await page.type(EMAIL);
    await page.send();
    vi.setSystemTime(START + 20_000);
    await page.says({ type: "expired", problem: MESSAGES["me.codeOver"] });
    expect(page.state()).toMatchObject({
      step: "contact",
      problem: MESSAGES["me.codeOver"],
      earlier: undefined,
    });
    expect(page.now()).toMatchObject({ value: EMAIL, waits: 40 });
    await page.send();
    expect(requestCode).toHaveBeenCalledTimes(1);
    // Another email may go at once.
    await page.type("other@lantern.test");
    expect(page.now().waits).toBe(0);
  });
});
