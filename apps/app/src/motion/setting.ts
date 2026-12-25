/** One of the phone's accessibility settings, read once and followed for the whole app. */
export type PhoneSetting = Readonly<{
  /** Undefined until the phone has said. */
  value: () => boolean | undefined;
  subscribe: (listener: () => void) => () => void;
}>;

/**
 * `read` asks the phone, `watch` follows changes. The phone is asked when the first screen listens. A change that
 * arrives before the first answer wins over it, and a phone that cannot say counts as `true`, the careful choice.
 */
export function phoneSetting(
  read: () => Promise<boolean>,
  watch: (changed: (value: boolean) => void) => void,
): PhoneSetting {
  let current: boolean | undefined;
  let asked = false;
  const listeners = new Set<() => void>();
  const publish = (next: boolean) => {
    if (next === current) {
      return;
    }
    current = next;
    for (const listener of listeners) {
      listener();
    }
  };
  const answer = (next: boolean) => {
    if (current === undefined) {
      publish(next);
    }
  };
  const ask = () => {
    if (asked) {
      return;
    }
    asked = true;
    watch(publish);
    void read().then(answer, () => answer(true));
  };
  return {
    value: () => current,
    subscribe(listener) {
      listeners.add(listener);
      ask();
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
