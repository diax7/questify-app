import { MESSAGES, createTranslator, type Language } from "@questify/shared";
import Module from "node:module";
import { basename } from "node:path";
import {
  createContext,
  createElement as h,
  useContext,
  type ComponentType,
  type ReactNode,
} from "react";
import { vi } from "vitest";

/**
 * Draws real parts in a unit test and reads the result: in the browser, through the real react-native-web, or on a phone,
 * through a stand-in for its layout. Import this file before the parts under test. Effects do not run here, so what a
 * part does over time is tested in its own plain module.
 */
const host = { phone: false, rtl: false };

type Style = Record<string, unknown>;
type Web = Record<string, any>;

/** Each side a style can name, and where it is when the box around it runs left to right, then right to left. */
const SIDES: Readonly<Record<string, readonly [string, string]>> = {
  start: ["left", "right"],
  end: ["right", "left"],
  marginStart: ["marginLeft", "marginRight"],
  marginEnd: ["marginRight", "marginLeft"],
  paddingStart: ["paddingLeft", "paddingRight"],
  paddingEnd: ["paddingRight", "paddingLeft"],
};
/** In an Arabic app React Native reads the plain sides as these (`YogaLayoutableShadowNode::swapStyleLeftAndRight`). */
const SWAPPED: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(SIDES).map(([logical, [plain]]) => [plain, logical]),
);

/**
 * The side a style lands on. These rules were checked against the Yoga sources of React Native 0.86.3, compiled and asked
 * the same questions: a place and a margin follow the box around a part, padding follows the part itself.
 */
function sideOf(name: string, around: unknown, own: unknown): string {
  const logical = host.rtl ? (SWAPPED[name] ?? name) : name;
  const direction = logical.startsWith("padding") ? own : around;
  return SIDES[logical]?.[direction === "rtl" ? 1 : 0] ?? logical;
}

const onPhone = (style: Style, around: unknown, own: unknown): Style =>
  Object.fromEntries(
    Object.entries(style)
      .filter(([name, value]) => name !== "direction" && value !== undefined)
      .map(([name, value]) => [sideOf(name, around, own), value]),
  );

vi.mock("react-native", async () => {
  const web = await vi.importActual<Web>("react-native-web");
  const Around = createContext<unknown>(undefined);
  const part = (Base: ComponentType<any>) =>
    function Part({ style, dir, ...props }: Record<string, unknown>) {
      const around = useContext(Around) ?? (host.rtl ? "rtl" : "ltr");
      if (!host.phone) return h(Base, { ...props, dir, style });
      const asked = typeof style === "function" ? style({ pressed: false }) : style;
      const flat = web["StyleSheet"].flatten([asked]) as Style;
      const own = flat["direction"] ?? around;
      const drawn = h(Base, { ...props, style: onPhone(flat, around, own) });
      return h(Around.Provider, { value: own }, drawn);
    };
  const [View, Image] = [part(web["View"]), part(web["Image"])];
  const animated = web["Animated"].createAnimatedComponent;
  return {
    ...web,
    View,
    Image,
    Pressable: part(web["Pressable"]),
    Animated: { ...web["Animated"], View: animated(View), Image: animated(Image) },
    // The browser's own needs a page to stand on; what it holds is what a test wants to see.
    Modal: ({ visible, children }: Record<string, unknown>) =>
      visible === true ? (children as ReactNode) : null,
    // Styles stay on the element, where a test can read them.
    StyleSheet: { ...web["StyleSheet"], create: (styles: unknown) => styles },
  };
});
vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));
vi.mock("@expo/vector-icons/Ionicons", () => ({
  default: ({ name, "aria-hidden": hidden, color }: Record<string, unknown>) =>
    h("i", { "data-icon": name, "aria-hidden": hidden, color }),
}));
vi.mock("#src/i18n/native.ts", () => ({
  layoutIsRtl: () => host.rtl,
  restartApp: vi.fn(() => Promise.resolve()),
}));
vi.mock("#src/i18n/useOverrides.ts", () => ({}));
/** A picture is known by its name in the registry, and one that an older part still loads itself by its file name. */
vi.mock("#src/art/registry.ts", () => ({
  ART: new Proxy({}, { get: (_, name) => ({ uri: String(name) }) }),
}));

type Loader = (to: { exports: unknown }, file: string) => void;
const loaders = Reflect.get(Module, "_extensions") as Record<string, Loader>;
for (const kind of [".webp", ".png", ".jpg"]) {
  loaders[kind] = (picture, file) => {
    picture.exports = { uri: basename(file) };
  };
}

const { renderToStaticMarkup } =
  await vi.importActual<Readonly<{ renderToStaticMarkup: (node: ReactNode) => string }>>(
    "react-dom/server",
  );
const { LanguageRoot } = await import("#src/i18n/provider.tsx");

export type Look = Readonly<{ language?: Language; phone?: boolean }>;

/** The HTML of a part in the app's root, in one language. */
export function draw(node: ReactNode, { language = "en", phone = false }: Look = {}): string {
  host.phone = phone;
  host.rtl = language === "ar";
  const translate = createTranslator(MESSAGES);
  const value = {
    language,
    rtl: host.rtl,
    t: (key: Parameters<typeof translate>[0], params?: Parameters<typeof translate>[2]) =>
      translate(key, language, params),
    switchLanguage: () => Promise.resolve(),
  };
  return renderToStaticMarkup(h(LanguageRoot, { value, children: node }));
}

/** Every style written in the HTML, as `{ "margin-left": "74px" }`, from the outside in. */
export function stylesIn(html: string): Readonly<Record<string, string>>[] {
  return [...html.matchAll(/style="([^"]*)"/gu)].map(([, text = ""]) =>
    Object.fromEntries(
      text
        .split(";")
        .filter((part) => part.includes(":"))
        .map((part) => {
          const colon = part.indexOf(":");
          return [part.slice(0, colon).trim(), part.slice(colon + 1).trim()];
        }),
    ),
  );
}
