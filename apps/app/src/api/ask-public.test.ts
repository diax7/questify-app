import { describe, expect, it } from "vitest";
import { askPublic } from "#src/api/ask-public.ts";
import type { ApiResult } from "#src/api/client.ts";
import type { AuthedResult } from "#src/api/session.ts";

const ok = (body: unknown): ApiResult => ({
  kind: "ok",
  status: 200,
  body,
  headers: new Headers(),
});

function doors(player: AuthedResult, guest: ApiResult = ok("guest")) {
  const asked: string[] = [];
  return {
    asked,
    api: {
      session: {
        request: async ({ method, path }: { method: string; path: string }) => {
          asked.push(`player ${method} ${path}`);
          return player;
        },
      },
      client: {
        request: async ({ method, path }: { method: string; path: string }) => {
          asked.push(`guest ${method} ${path}`);
          return guest;
        },
      },
    },
  };
}

describe("reading what anybody may read", () => {
  it("asks as the player who is signed in, and only once", async () => {
    const { api, asked } = doors(ok("player"));
    expect(await askPublic(api, "/v1/public/events/LANTERN")).toEqual(ok("player"));
    expect(asked).toEqual(["player GET /v1/public/events/LANTERN"]);
  });

  it("asks as a guest when nobody is signed in", async () => {
    const { api, asked } = doors({ kind: "signed_out" });
    expect(await askPublic(api, "/v1/public/events/LANTERN")).toEqual(ok("guest"));
    expect(asked).toEqual([
      "player GET /v1/public/events/LANTERN",
      "guest GET /v1/public/events/LANTERN",
    ]);
  });

  it("does not ask again as a guest after a refusal or without a connection", async () => {
    const refusal: ApiResult = {
      kind: "error",
      status: 429,
      code: "too_many_attempts",
      message: null,
      details: {},
      headers: new Headers(),
    };
    for (const answer of [refusal, { kind: "network" } as const]) {
      const { api, asked } = doors(answer);
      expect(await askPublic(api, "/v1/public/events/WRONG1")).toEqual(answer);
      expect(asked).toHaveLength(1);
    }
  });
});
