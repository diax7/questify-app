import { accountBackSchema } from "@questify/shared";
import { describe, expect, it } from "vitest";
import { readAccountBack } from "#src/lib/account-back.ts";

const OPEN = { state: "open", channel: "phone", contact: "+9665•••••12" };

describe("what the link to an earlier contact says", () => {
  it.each([
    OPEN,
    { ...OPEN, state: "taken", channel: "email" },
    { ...OPEN, state: "done", contact: null },
  ])("reads %j as the API writes it", (body) => {
    expect(accountBackSchema.safeParse(body).success).toBe(true);
    expect(readAccountBack(body)).toEqual(body);
  });

  it.each([
    undefined,
    null,
    "open",
    { ...OPEN, state: "gone" },
    { ...OPEN, channel: "post" },
    { state: "open", channel: "phone" },
  ])("does not trust %j", (body) => {
    expect(accountBackSchema.safeParse(body).success).toBe(false);
    expect(readAccountBack(body)).toBeUndefined();
  });
});
