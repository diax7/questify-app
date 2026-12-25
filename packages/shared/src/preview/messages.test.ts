import { describe, expect, it } from "vitest";
import {
  dashboardMessage,
  phoneMessage,
  readDashboardMessage,
  readPhoneMessage,
  PREVIEW_MISSING,
  PREVIEW_REFUSAL,
  type DashboardMessage,
  type PhoneMessage,
} from "./messages";

const QUEST = "11111111-1111-4111-8111-111111111111";

const FROM_PHONE: readonly PhoneMessage[] = [
  { type: "hello" },
  { type: "ready" },
  { type: "at", screen: "rewards" },
  { type: "at", screen: "other" },
  { type: "language", language: "ar" },
];
const TO_PHONE: readonly DashboardMessage[] = [
  { type: "answers", answers: { "/v1/me": { id: "x" } } },
  { type: "open", place: { screen: "quests", questId: QUEST } },
  { type: "open", place: { screen: "quests", view: "list" } },
  { type: "open", place: { screen: "home" } },
  { type: "celebrate" },
];

/** What a window may hear from something else: another library, an older page, a page that pretends. */
const NOT_OURS: readonly unknown[] = [
  undefined,
  null,
  "hello",
  { type: "hello" },
  { channel: "questify.preview.0", type: "hello" },
  { channel: "questify.preview.1" },
  { channel: "questify.preview.1", type: "sign_in" },
];

describe("the words between the dashboard and the phone", () => {
  it("read back as they were sent", () => {
    for (const message of FROM_PHONE) {
      expect(readPhoneMessage(phoneMessage(message))).toMatchObject(message);
    }
    for (const message of TO_PHONE) {
      expect(readDashboardMessage(dashboardMessage(message))).toMatchObject(message);
    }
  });

  it("are dropped when they are not one of ours", () => {
    for (const data of NOT_OURS) {
      expect(readPhoneMessage(data)).toBeUndefined();
      expect(readDashboardMessage(data)).toBeUndefined();
    }
  });

  it("go one way only: a phone cannot say what only the dashboard says, and the other way round", () => {
    for (const message of TO_PHONE) {
      expect(readPhoneMessage(dashboardMessage(message))).toBeUndefined();
    }
    for (const message of FROM_PHONE) {
      expect(readDashboardMessage(phoneMessage(message))).toBeUndefined();
    }
  });

  it("carry nothing beside their own fields", () => {
    const extra = { ...phoneMessage({ type: "hello" }), token: "x" };
    expect(readPhoneMessage(extra)).toBeUndefined();
    const nowhere = dashboardMessage({ type: "open", place: { screen: "home" } });
    expect(
      readDashboardMessage({ ...nowhere, place: { screen: "home", url: "https://example.com" } }),
    ).toBeUndefined();
    expect(
      readDashboardMessage({ ...nowhere, place: { screen: "quests", questId: "../settings" } }),
    ).toBeUndefined();
  });

  it("refuse an action, and say what is not there, in both languages", () => {
    expect(PREVIEW_REFUSAL).toEqual({
      status: 409,
      body: {
        code: "preview_only",
        message: { ar: "هذه معاينة فقط", en: "This is only a preview" },
        details: {},
      },
    });
    expect(PREVIEW_MISSING).toMatchObject({
      status: 404,
      body: {
        code: "not_found",
        message: { ar: "لم نجد ما تبحث عنه.", en: "We couldn't find that." },
      },
    });
  });
});
