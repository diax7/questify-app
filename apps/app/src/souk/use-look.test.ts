import type { CardLayout } from "@questify/shared";
import { expect, it } from "vitest";
import { runHook } from "#src/testing/run-hook.ts";
import { useLook } from "#src/souk/use-look.ts";

it("looks as the organizer wants it, also when that comes after the shop, until the player takes the other look", async () => {
  const event: { look: CardLayout } = { look: "grid" };
  const hook = await runHook(() => useLook(event.look));
  const look = () => hook.now()[0];
  expect(look()).toBe("grid");
  event.look = "list";
  await hook.draws();
  expect(look()).toBe("list");

  await hook.does(() => hook.now()[1]("grid"));
  expect(look()).toBe("grid");
  await hook.does(() => hook.now()[1]("list"));
  event.look = "grid";
  await hook.draws();
  expect(look()).toBe("list");
  await hook.leaves();
});
