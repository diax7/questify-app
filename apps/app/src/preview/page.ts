/** What a window hears from another one. */
export type Heard = Readonly<{ source: unknown; origin: string; data: unknown }>;

/** The parts of a browser's window the preview works with, typed here because the app compiles without the DOM library. */
export type Page = Readonly<{
  location: Readonly<{
    origin: string;
    pathname: string;
    search: string;
    replace: (address: string) => void;
  }>;
  /** The window that frames this one, or this one itself when nobody does. */
  parent: Readonly<{ postMessage: (data: unknown, origin: string) => void }>;
  history: object;
  document: Readonly<{ dispatchEvent: (event: object) => unknown; hasFocus: () => boolean }>;
  HTMLElement: Readonly<{ prototype: { focus: (this: object, options?: object) => void } }>;
  addEventListener: (name: "message", listener: (event: Heard) => void) => void;
  dispatchEvent: (event: object) => unknown;
  Event: new (name: string) => object;
}>;

export const page = (): Page => globalThis as unknown as Page;
