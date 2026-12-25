import { expect, it } from "vitest";
import { visibleScope } from "./visible-scope.ts";
it("can reassign the last deleted draft without granting access to all events", () => {
  const events = [{ id: "current" }, { id: "another" }];
  const selected = visibleScope(["deleted"], events);
  expect(selected).toEqual([]);
  expect([...selected, "current"]).toEqual(["current"]);
  expect(visibleScope(["deleted", "another"], events)).toEqual(["another"]);
});
