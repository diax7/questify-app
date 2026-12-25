import { act, createElement, type ReactNode } from "react";
import { vi } from "vitest";

type Root = Readonly<{ render: (node: ReactNode) => void; unmount: () => void }>;

const { createRoot } =
  await vi.importActual<Readonly<{ createRoot: (page: unknown) => Root }>>("react-dom/client");

const document = { nodeType: 9, activeElement: null, addEventListener: () => undefined };
/** React asks the window which event it is in and which frame has the focus: nothing on this page is a frame. */
const view = { document, HTMLIFrameElement: EventTarget };

/** Lets React settle: its effects, and what the promises of the work bring. */
const settled = (work: () => unknown) =>
  act(async () => {
    await work();
  });

/** Where React puts a part that draws nothing: just enough of an element for it to start and stop. */
function emptyPage(): unknown {
  const page: Record<string, unknown> = {
    nodeType: 1,
    nodeName: "DIV",
    tagName: "DIV",
    namespaceURI: "http://www.w3.org/1999/xhtml",
    textContent: "",
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  page["ownerDocument"] = { ...document, defaultView: view };
  return page;
}

export type Running<T> = Readonly<{
  /** What the hook gives now. */
  now: () => T;
  /** Does something and lets React settle. */
  does: (work: () => unknown) => Promise<void>;
  /** The screen draws again. */
  draws: () => Promise<void>;
  leaves: () => Promise<void>;
}>;

/**
 * Runs a hook with the real React, its effects included, in a part that draws nothing. `draw` hands what it gives to other
 * parts; they have to draw nothing themselves.
 */
export async function runHook<T>(
  use: () => T,
  draw: (value: T) => ReactNode = () => null,
): Promise<Running<T>> {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, window: view });
  const shown: { value?: T } = {};
  const Probe = () => {
    const value = use();
    shown.value = value;
    return draw(value);
  };
  const root = createRoot(emptyPage());
  const draws = () => settled(() => root.render(createElement(Probe)));
  await draws();
  return {
    now: () => shown.value as T,
    does: settled,
    draws,
    leaves: () => settled(() => root.unmount()),
  };
}
