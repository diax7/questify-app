import { afterEach, describe, expect, it, vi } from "vitest";
import type { PreviewPicture } from "@questify/shared";

const requestJson = vi.hoisted(() => vi.fn());
vi.mock("#src/lib/post-json.ts", async (original) => ({
  ...(await original<typeof import("./post-json.ts")>()),
  requestJson,
}));

import { askForPicture, pictureBook } from "./phone-pictures.ts";
import { FROM_A_TIMER } from "./post-json.ts";

const NOW = Date.parse("2027-01-10T14:00:00.000Z");
const picture = (id: string, seconds = 300): PreviewPicture => ({
  url: `https://media.test/v1/media/${id}`,
  expiresAt: new Date(NOW + seconds * 1000).toISOString(),
});
const settle = () => new Promise((resolve) => setImmediate(resolve));

afterEach(() => {
  requestJson.mockReset();
  vi.unstubAllGlobals();
});

describe("askForPicture", () => {
  const event = { organizerId: "org-1", eventId: "event-1" };

  it("asks the team's own door for the signed link, as a read nobody pressed for", async () => {
    requestJson.mockResolvedValue({ ok: true, body: picture("a") });
    await expect(askForPicture(event, "a")).resolves.toEqual(picture("a"));
    expect(requestJson).toHaveBeenCalledExactlyOnceWith(
      "GET",
      "/v1/organizers/org-1/events/event-1/images/a",
      undefined,
      { accept: "application/json", ...FROM_A_TIMER },
      expect.anything(),
    );
  });

  it("gets the link of a picture that the page itself has just shown from this address", async () => {
    // As a browser does whose store holds the picture, and whose answer did not say that it depends on what was asked for.
    const fetchLike = vi.fn(async (_path: string, { cache }: RequestInit) =>
      cache === "no-store" ? Response.json(picture("logo")) : new Response("\u0089PNG"),
    );
    vi.stubGlobal("fetch", fetchLike);
    const { requestJson: real } =
      await vi.importActual<typeof import("./post-json.ts")>("./post-json.ts");
    requestJson.mockImplementation(real);
    await expect(askForPicture(event, "logo")).resolves.toEqual(picture("logo"));
  });

  it("has none after a refusal or an answer that is no link", async () => {
    for (const answer of [
      { ok: false, body: picture("a"), status: 404 },
      { ok: true, body: undefined, status: 200 },
      { ok: true, body: { url: "https://media.test/v1/media/a" }, status: 200 },
    ]) {
      requestJson.mockResolvedValueOnce(answer);
      await expect(askForPicture(event, "a")).resolves.toBeNull();
    }
  });

  it("does not know yet after a lost connection, a broken server or too many questions", async () => {
    for (const status of [0, 503, 429]) {
      requestJson.mockResolvedValueOnce({ ok: false, body: undefined, status });
      await expect(askForPicture(event, "a"), String(status)).resolves.toBeUndefined();
    }
  });
});

describe("pictureBook", () => {
  it("asks for each picture once, a few at a time, and tells them together", async () => {
    let running = 0;
    let most = 0;
    const ask = vi.fn(async (id: string) => {
      running += 1;
      most = Math.max(most, running);
      await settle();
      running -= 1;
      return picture(id);
    });
    const tell = vi.fn();
    const book = pictureBook(ask, tell, () => NOW);
    book.want(["1", "2", "3", "4", "5", "6"]);
    book.want(["6", "7"]);
    await vi.waitFor(() => expect(tell).toHaveBeenCalled());
    expect(most).toBe(4);
    expect(ask).toHaveBeenCalledTimes(7);
    expect(tell).toHaveBeenCalledTimes(1);
    expect(Object.keys(tell.mock.calls[0]?.[0] as object)).toHaveLength(7);
    book.want(["1", "7"]);
    await settle();
    expect(ask).toHaveBeenCalledTimes(7);
    expect(tell).toHaveBeenCalledTimes(1);
  });

  it("tells what it knows on the way when the answers take long, the first it was asked for first", async () => {
    let now = NOW;
    const ask = vi.fn(async (id: string) => {
      await settle();
      now += 300;
      return picture(id);
    });
    const tell = vi.fn();
    const book = pictureBook(ask, tell, () => now);
    book.want(["logo", "cover", "1", "2", "3", "4", "5"]);
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(7));
    await settle();
    const told = tell.mock.calls.map(([pictures]) => Object.keys(pictures as object));
    expect(told[0]).toEqual(["logo", "cover"]);
    expect(told.at(-1)).toHaveLength(7);
    expect(told.length).toBeLessThan(7);
  });

  it("tells that a refused picture is none and does not ask for it again", async () => {
    const ask = vi.fn((id: string) => Promise.resolve(id === "gone" ? null : picture(id)));
    const tell = vi.fn();
    const book = pictureBook(ask, tell, () => NOW);
    book.want(["gone", "a"]);
    await settle();
    expect(tell).toHaveBeenLastCalledWith({ gone: null, a: picture("a") });
    book.want(["gone"]);
    book.renew();
    await settle();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("asks for a picture that got no answer again, with the next renewal and not with every edit", async () => {
    let there = false;
    const ask = vi.fn((id: string) => Promise.resolve(there ? picture(id) : undefined));
    const tell = vi.fn();
    const book = pictureBook(ask, tell, () => NOW);
    book.want(["logo"]);
    await settle();
    expect(tell).toHaveBeenLastCalledWith({});
    book.want(["logo"]);
    await settle();
    expect(ask).toHaveBeenCalledTimes(1);
    there = true;
    book.renew();
    await settle();
    expect(tell).toHaveBeenLastCalledWith({ logo: picture("logo") });
    book.renew();
    await settle();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("renews the links that end soon, and only those", async () => {
    let now = NOW;
    let seconds = 300;
    const ask = vi.fn((id: string) => Promise.resolve(picture(id, id === "long" ? 9000 : seconds)));
    const tell = vi.fn();
    const book = pictureBook(ask, tell, () => now);
    book.want(["short", "long"]);
    await settle();
    now += 200_000;
    book.renew();
    await settle();
    expect(ask).toHaveBeenCalledTimes(2);
    now += 20_000;
    seconds = 600;
    book.renew();
    await settle();
    expect(ask.mock.calls.map(([id]) => id)).toEqual(["short", "long", "short"]);
    expect(tell).toHaveBeenLastCalledWith({
      short: picture("short", 600),
      long: picture("long", 9000),
    });
  });
});
