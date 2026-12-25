"use client";

import { useEffect, useState } from "react";

/** What `value` was when it last stood still for `ms`: typing is searched for once it pauses, not with every letter. */
export function useLater<Value>(value: Value, ms: number): Value {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
