import { describe, expect, it } from "vitest";
import {
  addressOf,
  daysInOrder,
  filtersIn,
  logPath,
  readLog,
  type LogFilters,
} from "#src/lib/console-log.ts";

const admin = "0d7a346c-5110-48b5-9007-beff7109f86e";
const inAddress = (text: string): LogFilters => filtersIn(new URLSearchParams(text));

describe("the filters in the address of the Admin log", () => {
  it("are read by their short names", () => {
    expect(inAddress("")).toEqual({});
    expect(inAddress(`admin=${admin}&action=event.suspend&from=2026-12-01&views=1`)).toEqual({
      admin,
      action: "event.suspend",
      from: "2026-12-01",
      views: "1",
    });
  });

  it("are left out when the API would refuse them", () => {
    expect(inAddress("admin=me&action=Suspend&from=1999-12-31&to=soon&views=2&other=1")).toEqual(
      {},
    );
    expect(inAddress("from=2026-12-24&to=2026-12-01")).toEqual({ from: "2026-12-24" });
    expect(inAddress("from=2026-12-24&to=2026-12-24")).toEqual({
      from: "2026-12-24",
      to: "2026-12-24",
    });
  });

  it("go back into it, and the ones that are gone leave it", () => {
    expect(addressOf({ from: "2026-12-01" })).toEqual({
      admin: null,
      organizer: null,
      event: null,
      action: null,
      from: "2026-12-01",
      to: null,
      views: null,
    });
  });
});

describe("daysInOrder", () => {
  it("takes one day, an open end and the same day twice", () => {
    expect(daysInOrder({})).toBe(true);
    expect(daysInOrder({ to: "2026-12-01" })).toBe(true);
    expect(daysInOrder({ from: "2026-12-01", to: "2026-12-01" })).toBe(true);
    expect(daysInOrder({ from: "2026-12-02", to: "2026-12-01" })).toBe(false);
  });
});

describe("reading the log", () => {
  it("asks with the API's names, and after the last entry for more", () => {
    expect(logPath({}, null)).toBe("/v1/admin/activity");
    expect(logPath({ admin, to: "2026-12-01" }, "77")).toBe(
      `/v1/admin/activity?adminId=${admin}&to=2026-12-01&cursor=77`,
    );
  });

  it("answers undefined for a body that is not the expected shape", () => {
    expect(readLog({ entries: [], next: null })).toEqual({ rows: [], next: null });
    expect(readLog({ entries: [{ id: "1" }], next: null })).toBeUndefined();
    expect(readLog(undefined)).toBeUndefined();
  });
});
