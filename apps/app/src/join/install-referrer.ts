import { Linking } from "react-native";
import { routeForIncoming } from "#src/join/deep-link.ts";
import { playInstallReferrer } from "#src/platform/play-install.ts";

const INSTALL_WAIT_MS = 1000;

/** Play has already decoded the outer query. Accept only the event page's single join parameter. */
export function routeForReferrer(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = /^join=([A-Za-z0-9]{4,12})$/.exec(value)?.[1];
  return code === undefined ? null : `/join/${code.toUpperCase()}?via=link`;
}

/**
 * FR-113, FR-1801. An explicit link belongs to Expo Router, even if it arrives while Play is
 * answering. Share one deadline across the two native reads and discard any answers after it.
 */
export function startInstallJoin(open: (path: string) => void): () => void {
  let active = true;
  const subscription = Linking.addEventListener("url", ({ url }) => {
    if (routeForIncoming(url) !== "/") cancel();
  });
  const timer = setTimeout(() => finish(null), INSTALL_WAIT_MS);

  function cancel() {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    subscription.remove();
  }

  function finish(route: string | null) {
    if (!active) return;
    cancel();
    open(route ?? "/intro");
  }

  async function read() {
    // The first visit to / may itself be Back from a card opened by an explicit link.
    if ((await Linking.getInitialURL()) !== null || !active) return null;
    return routeForReferrer(await playInstallReferrer());
  }

  void read().then(finish, () => finish(null));
  return cancel;
}
