"use client";

import { useEffect, useState } from "react";

/**
 * What is newest, but never a new one while it is held: something stands on it that may not go under somebody's hands, as an
 * open drawer they write in. It turns as soon as it is let go. The same value must come as the same object.
 */
export function useHeld<Value extends string | object>(next: Value, held: boolean): Value {
  const [shown, setShown] = useState(next);
  useEffect(() => {
    if (!held) {
      setShown(next);
    }
  }, [next, held]);
  return shown;
}
