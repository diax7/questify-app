import { describe, expect, it } from "vitest";
import { GET } from "#src/app/[lang]/e/route.ts";

const send = (query: string, lang = "ar") =>
  GET(new Request(`http://localhost/${lang}/e${query}`), { params: Promise.resolve({ lang }) });

describe("the code form without scripts", () => {
  it.each([
    ["?code=lantern", "/ar/e/LANTERN"],
    ["?code=%20lan%20tern%20", "/ar/e/LANTERN"],
    ["?code=https%3A%2F%2Fevil.test%2Fx", "/ar/e/HTTPS%3A%2F%2FEVIL.TEST%2FX"],
    ["?code=", "/ar"],
    ["", "/ar"],
  ])("goes from %s to %s", async (query, path) => {
    const answer = await send(query);
    expect(answer.status).toBe(307);
    expect(answer.headers.get("location")).toBe(path);
  });

  it("is not found in a language the site does not speak", async () => {
    expect((await send("?code=LANTERN", "fr")).status).toBe(404);
  });
});
