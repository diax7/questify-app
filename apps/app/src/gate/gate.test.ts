import { draw } from "#src/testing/draw.ts";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { createElement as h } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { outdated } from "#src/api/outdated.ts";
import type { StateAction } from "#src/components/StateView.tsx";
import { AppCrashed, ScreenCrashed } from "#src/gate/Crashed.tsx";
import { NotFoundScreen } from "#src/gate/NotFound.tsx";
import { UpdateGate } from "#src/gate/UpdateGate.tsx";
import { restartApp } from "#src/i18n/native.ts";
import { openUpdate } from "#src/platform/update.ts";

const route = vi.hoisted(() => ({ path: "/journey", replace: vi.fn() }));
vi.mock("expo-router", () => ({
  router: { replace: route.replace },
  usePathname: () => route.path,
}));
vi.mock("#src/components/Screen.tsx", () => ({
  Screen: ({ children }: { children: unknown }) => children,
}));
vi.mock("#src/components/Moment.tsx", () => ({
  Moment: ({ children }: { children: unknown }) => children,
}));
vi.mock("#src/platform/update.ts", () => ({
  addressNow: () => "https://fair.test/play/journey",
  openUpdate: vi.fn(),
  updateAtOnce: vi.fn(),
}));
/** The buttons of the last page that was drawn, by their words. */
const buttons = new Map<string, () => void>();
vi.mock("#src/components/Controls.tsx", () => ({
  Button: ({ label, onPress }: StateAction) => {
    buttons.set(label, onPress);
    return h("button", null, label);
  },
}));

const retry = vi.fn(() => Promise.resolve());
const press = (label: string) => buttons.get(label)?.();
const refusal = {
  kind: "error",
  status: 426,
  code: "update_required",
  message: null,
  details: { minimumVersion: "2.0.0" },
  headers: new Headers(),
} as const;

beforeEach(() => {
  buttons.clear();
  vi.clearAllMocks();
  route.path = "/journey";
});

describe("a screen that broke", () => {
  it("says so in both languages, with a way to try again and a way home", () => {
    const page = h(ScreenCrashed, { retry });
    expect(draw(page, { language: "en" })).toContain("Couldn&#x27;t load");
    expect([...buttons.keys()]).toEqual(["Try again", "Home"]);
    buttons.clear();
    const arabic = draw(page, { language: "ar" });
    expect(arabic).toContain("تعذّر التحميل");
    expect(arabic).toContain('role="alert"');
    expect([...buttons.keys()]).toEqual(["إعادة المحاولة", "الرئيسية"]);
  });

  it("leaves for home and draws the frame again, which may hold home itself", () => {
    draw(h(ScreenCrashed, { retry }));
    press("Home");
    expect(route.replace).toHaveBeenCalledExactlyOnceWith("/home");
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("offers no way home when it is home that broke", () => {
    route.path = "/home";
    draw(h(ScreenCrashed, { retry }));
    expect([...buttons.keys()]).toEqual(["Try again"]);
  });
});

describe("the app's own frame that broke", () => {
  it("still has words, without the language, the theme or a loaded font", () => {
    const english = draw(h(AppCrashed, { retry }), { language: "en" });
    expect(english).toContain("Couldn&#x27;t load");
    expect(english).toContain("Try again");
    const arabic = draw(h(AppCrashed, { retry }), { language: "ar" });
    expect(arabic).toContain("تعذّر التحميل");
    expect(arabic).toContain("إعادة المحاولة");
  });

  it("asks nothing of the app's own providers", () => {
    const source = readFileSync(join(import.meta.dirname, "Crashed.tsx"), "utf8");
    const page = source.slice(source.indexOf("export function AppCrashed"));
    expect(page).not.toMatch(/useI18n|useTheme|<AppText|<Button|<StateView|<Screen/);
  });
});

describe("every frame of the app", () => {
  const app = join(import.meta.dirname, "../../app");
  const layouts = readdirSync(app, { recursive: true, withFileTypes: true })
    .filter((file) => file.name === "_layout.tsx")
    .map((file) => join(file.parentPath, file.name));

  it("has a page for its own faults", () => {
    expect(layouts.length).toBeGreaterThan(3);
    for (const file of layouts) {
      expect(readFileSync(file, "utf8"), relative(app, file)).toMatch(
        /export \{ (?:App|Screen)Crashed as ErrorBoundary \}/,
      );
    }
  });

  it("keeps the fault of one screen inside that screen", () => {
    expect(readFileSync(join(app, "_layout.tsx"), "utf8")).toContain(
      "unstable_settings = { screenErrorBoundary: ScreenCrashed }",
    );
  });
});

describe("a build the server refuses", () => {
  it("shows the one page in place of the app, until the server takes the build again", () => {
    const app = h(UpdateGate, null, "every screen");
    expect(draw(app)).toContain("every screen");
    outdated.report(refusal);
    const refused = draw(app);
    expect(refused).toContain("A new version is ready");
    expect(refused).not.toContain("every screen");
    expect(draw(app, { language: "ar" })).toContain("الإصدار الجديد جاهز");
    press("Update the app");
    expect(openUpdate).toHaveBeenCalledExactlyOnceWith(
      outdated.current(),
      "https://fair.test/play/journey",
    );
    outdated.report({ kind: "ok", status: 200, body: {}, headers: new Headers() });
    expect(draw(app)).toContain("every screen");
  });
});

describe("an address that leads nowhere", () => {
  it("has a name in both languages and one way out", () => {
    expect(draw(h(NotFoundScreen))).toContain("Page not found");
    press("Home");
    expect(route.replace).toHaveBeenCalledExactlyOnceWith("/home");
    expect(draw(h(NotFoundScreen), { language: "ar" })).toContain("الصفحة غير موجودة");
  });

  it("shows nobody the router's own list of screens", () => {
    const config = JSON.parse(
      readFileSync(join(import.meta.dirname, "../../app.json"), "utf8"),
    ) as { expo: { plugins: unknown[] } };
    expect(config.expo.plugins).toContainEqual(["expo-router", { sitemap: false }]);
    const file = join(import.meta.dirname, "../../app/+not-found.tsx");
    expect(readFileSync(file, "utf8")).toContain("export default NotFoundScreen");
  });
});

describe("a crash page", () => {
  it("draws again at the first press, and starts the app again when that did not help", () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(10_000_000);
    draw(h(ScreenCrashed, { retry }));
    press("Try again");
    expect([retry.mock.calls.length, vi.mocked(restartApp).mock.calls.length]).toEqual([1, 0]);
    clock.mockReturnValue(10_020_000);
    press("Try again");
    expect([retry.mock.calls.length, vi.mocked(restartApp).mock.calls.length]).toEqual([1, 1]);
    clock.mockReturnValue(10_120_000);
    press("Try again");
    expect([retry.mock.calls.length, vi.mocked(restartApp).mock.calls.length]).toEqual([2, 1]);
    clock.mockRestore();
  });
});
