import { beforeEach, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({
  os: "ios" as "ios" | "android",
  level: 0.4,
  asked: [] as string[],
  refuses: false,
}));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return phone.os;
    },
  },
}));
vi.mock("expo-brightness", () => ({
  getBrightnessAsync: () => Promise.resolve(phone.level),
  setBrightnessAsync: (level: number) => {
    if (phone.refuses) return Promise.reject(new Error("not allowed"));
    phone.asked.push(`set ${level}`);
    phone.level = level;
    return Promise.resolve();
  },
  restoreSystemBrightnessAsync: () => {
    phone.asked.push("the phone's own");
    return Promise.resolve();
  },
}));

const { brighten, restore } = await import("#src/platform/brightness.ts");
const settled = () => new Promise((done) => setTimeout(done));

beforeEach(async () => {
  restore();
  await settled();
  Object.assign(phone, { os: "ios", level: 0.4, asked: [], refuses: false });
});

it("puts an iPhone's screen back to what it was, also when the page is left at once", async () => {
  brighten();
  await settled();
  expect(phone.level).toBe(1);
  restore();
  await settled();
  expect(phone.level).toBe(0.4);
  brighten();
  restore();
  await settled();
  expect(phone.level).toBe(0.4);
});

it("remembers the first value when it is made bright twice, and puts it back once", async () => {
  brighten();
  brighten();
  restore();
  restore();
  await settled();
  expect(phone.asked).toEqual(["set 1", "set 1", "set 0.4"]);
});

it("leaves a screen alone that a person has made darker meanwhile", async () => {
  brighten();
  await settled();
  phone.level = 0.6;
  restore();
  await settled();
  expect(phone.level).toBe(0.6);
});

it("lets an Android phone follow its own setting again", async () => {
  phone.os = "android";
  brighten();
  restore();
  await settled();
  expect(phone.asked).toEqual(["set 1", "the phone's own"]);
});

it("goes on after a phone that did not let it", async () => {
  phone.refuses = true;
  brighten();
  await settled();
  phone.refuses = false;
  restore();
  brighten();
  await settled();
  expect(phone.level).toBe(1);
});
