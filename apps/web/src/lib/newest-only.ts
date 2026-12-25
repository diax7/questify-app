/**
 * Sends one value at a time. What is asked for while another is on its way waits, and only the newest of it goes next:
 * quick presses neither overtake each other nor pile up. `settled` hears the last answer alone, with the value it is for.
 */
export function newestOnly<Value, Answer>(
  send: (value: Value) => Promise<Answer>,
  settled: (answer: Answer, value: Value) => void,
): (value: Value) => Promise<void> {
  const waiting: Value[] = [];
  let sending = false;
  return async (value) => {
    waiting[0] = value;
    if (sending) {
      return;
    }
    sending = true;
    for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
      const answer = await send(next);
      if (waiting.length === 0) {
        settled(answer, next);
      }
    }
    sending = false;
  };
}
