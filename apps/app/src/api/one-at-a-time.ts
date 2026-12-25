/**
 * One call at a time: whoever asks while one is on its way gets that one. A call that fails still ends. It starts a
 * breath later, so that one which is told "the connection is back" by its own answer cannot start itself again.
 */
export function oneAtATime(call: () => unknown): () => Promise<void> {
  let running: Promise<void> | undefined;
  const ended = (): void => {
    running = undefined;
  };
  return () => (running ??= Promise.resolve().then(call).then(ended, ended));
}
