import { describe, expect, it } from "vitest";
import { keepKey } from "#src/api/kept-key.ts";

function setup() {
  let made = 0;
  return keepKey(() => `key-${++made}`);
}

describe("the key a request keeps", () => {
  it("is the same while the same request is sent again, and another for another one", () => {
    const keys = setup();
    expect(keys.of("a")).toBe("key-1");
    expect(keys.of("a")).toBe("key-1");
    expect(keys.of("b")).toBe("key-2");
    expect(keys.of("a")).toBe("key-3");
  });

  it("is a new one once the server has done it", () => {
    const keys = setup();
    keys.of("a");
    keys.done();
    expect(keys.of("a")).toBe("key-2");
  });
});
