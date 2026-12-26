import { holdClock } from "#src/testing/screen.ts";
import { runHook } from "#src/testing/run-hook.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { momentStarted, sheetOpened } from "#src/components/sheet-count.ts";
import { NOTICE_MS, useNotices, type Notice } from "#src/questify/use-notices.ts";

beforeEach(holdClock);
afterEach(() => {
  vi.useRealTimers();
});

const wanderer: Notice = { text: "New achievement: Wanderer", art: "medal-gold" };
const quest: Notice = { text: "+50 XP", art: "xp" };

describe("news that comes by itself", () => {
  it("shows one line after another, each with its picture and for its own seconds", async () => {
    const news = await runHook(() => useNotices(true));
    await news.does(() => news.now().add([wanderer, quest]));
    expect(news.now().shown).toEqual(wanderer);
    await news.does(() => vi.advanceTimersByTime(NOTICE_MS));
    expect(news.now().shown).toEqual(quest);
    await news.does(() => vi.advanceTimersByTime(NOTICE_MS));
    expect(news.now().shown).toBeUndefined();
    await news.leaves();
  });

  it("shows two lines that read the same one after the other, and lets both go", async () => {
    const news = await runHook(() => useNotices(true));
    await news.does(() => news.now().add([{ ...quest }, { ...quest }]));
    await news.does(() => vi.advanceTimersByTime(NOTICE_MS));
    expect(news.now().shown).toEqual(quest);
    await news.does(() => vi.advanceTimersByTime(NOTICE_MS));
    expect(news.now().shown).toBeUndefined();
    await news.leaves();
  });

  it("waits while a sheet is open, and its seconds start only when that has gone", async () => {
    const news = await runHook(() => useNotices(true));
    const closed = sheetOpened();
    await news.does(() => news.now().add([wanderer]));
    expect(news.now().shown).toBeUndefined();
    await news.does(() => vi.advanceTimersByTime(NOTICE_MS * 3));
    await news.does(closed);
    expect(news.now().shown).toEqual(wanderer);
    await news.does(() => vi.advanceTimersByTime(NOTICE_MS - 1));
    expect(news.now().shown).toBeDefined();
    await news.does(() => vi.advanceTimersByTime(1));
    expect(news.now().shown).toBeUndefined();
    await news.leaves();
  });

  it("goes on with the seconds it has left when a sheet covered it, and starts the next line with all of them", async () => {
    const news = await runHook(() => useNotices(true));
    await news.does(() => news.now().add([wanderer, quest]));
    await news.does(() => vi.advanceTimersByTime(NOTICE_MS - 1000));
    const covered: (() => void)[] = [];
    await news.does(() => void covered.push(sheetOpened()));
    expect(news.now().shown).toBeUndefined();
    await news.does(() => vi.advanceTimersByTime(NOTICE_MS));
    await news.does(() => covered.forEach((closed) => closed()));
    expect(news.now().shown).toEqual(wanderer);
    await news.does(() => vi.advanceTimersByTime(1000));
    expect(news.now().shown).toEqual(quest);
    await news.does(() => vi.advanceTimersByTime(NOTICE_MS - 1));
    expect(news.now().shown).toEqual(quest);
    await news.does(() => vi.advanceTimersByTime(1));
    expect(news.now().shown).toBeUndefined();
    await news.leaves();
  });

  it("waits for a moment on the page, also when a sheet closes before it", async () => {
    const news = await runHook(() => useNotices(true));
    const closed = sheetOpened();
    const over = momentStarted();
    await news.does(() => news.now().add([wanderer]));
    await news.does(closed);
    expect(news.now().shown).toBeUndefined();
    await news.does(over);
    expect(news.now().shown).toEqual(wanderer);
    await news.leaves();
  });

  it("stands back while greater news is about to open, and comes after it", async () => {
    const page = { greater: true };
    const news = await runHook(() => useNotices(true, page.greater));
    await news.does(() => news.now().add([wanderer]));
    expect(news.now().shown).toBeUndefined();
    page.greater = false;
    await news.draws();
    expect(news.now().shown).toEqual(wanderer);
    await news.leaves();
  });

  it("goes sooner when it is tapped away", async () => {
    const news = await runHook(() => useNotices(true));
    await news.does(() => news.now().add([wanderer, quest]));
    await news.does(() => news.now().dismiss());
    expect(news.now().shown).toEqual(quest);
    await news.leaves();
  });

  it("is one person's: nothing that waits, or comes after the sign-out, is shown to the next", async () => {
    const phone = { signedIn: true };
    const news = await runHook(() => useNotices(phone.signedIn));
    const turns = async (signedIn: boolean) => {
      phone.signedIn = signedIn;
      await news.draws();
    };
    const closed = sheetOpened();
    await news.does(() => news.now().add([wanderer]));
    await turns(false);
    await news.does(() => news.now().add([quest]));
    await turns(true);
    await news.does(closed);
    expect(news.now().shown).toBeUndefined();
    await news.leaves();
  });
});
