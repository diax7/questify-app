import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { connectionTroubleOf, DRIVER_MESSAGES } from "#src/db/trouble";

const withCode = (code: string): Error => Object.assign(new Error("from the database"), { code });

describe("connectionTroubleOf", () => {
  it.each([
    ["08006", "connection failure"],
    ["08001", "could not establish the connection"],
    ["57P01", "ended by an administrator"],
    ["57P02", "crash shutdown"],
    ["57P03", "cannot connect now"],
    ["57P05", "idle session timeout"],
    ["25P03", "idle in transaction timeout"],
    ["25P04", "transaction timeout"],
    ["53300", "too many connections"],
    ["ECONNREFUSED", "nobody listens"],
    ["ECONNRESET", "cut by the other side"],
    ["ETIMEDOUT", "no answer from the network"],
    ["EPIPE", "written to a closed connection"],
    ["ENOTFOUND", "the name does not resolve"],
  ])("names %s (%s) by its code", (code) => {
    expect(connectionTroubleOf(withCode(code))).toBe(code);
  });

  it.each([
    ["08P01", "our own statement was malformed"],
    ["23505", "unique violation"],
    ["40P01", "deadlock"],
    ["55P03", "lock timeout"],
    ["57014", "statement timeout"],
    ["28P01", "wrong password"],
    ["XX000", "internal error"],
    ["ES423", "one of our own refusals"],
    ["ENOENT", "a file, not a connection"],
  ])("leaves %s (%s) alone: the connection itself is fine", (code) => {
    expect(connectionTroubleOf(withCode(code))).toBeUndefined();
  });

  it("leaves an ordinary error and a thrown value alone", () => {
    expect(connectionTroubleOf(new Error("Nothing to do with it"))).toBeUndefined();
    expect(connectionTroubleOf("Query read timeout")).toBeUndefined();
    expect(connectionTroubleOf(undefined)).toBeUndefined();
  });

  it("reads a database error by its code, never by its message", () => {
    const error = Object.assign(new Error("Query read timeout"), { code: "23505" });
    expect(connectionTroubleOf(error)).toBeUndefined();
  });

  it.each([...DRIVER_MESSAGES])("names the driver's own error %j", (message, code) => {
    expect(connectionTroubleOf(new Error(message))).toBe(code);
  });

  it("knows only messages the installed driver really raises", () => {
    const fromApi = createRequire(import.meta.url);
    const fromDriver = createRequire(fromApi.resolve("pg"));
    const sources = [fromApi.resolve("pg/lib/client.js"), fromDriver.resolve("pg-pool")]
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    const unknown = [...DRIVER_MESSAGES.keys()].filter((text) => !sources.includes(`'${text}'`));
    expect(unknown).toEqual([]);
  });
});
