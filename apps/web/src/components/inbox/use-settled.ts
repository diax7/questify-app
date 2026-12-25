"use client";

import { useEffect, useState } from "react";

const SETTLE_MS = 400;

/**
 * False for a moment after another item has come on screen. A button that decides about it stays off that long: the second
 * tap of a double tap, made for the item before it, then decides nothing.
 */
export function useSettled(about: string): boolean {
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(about), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [about]);
  return settled === about;
}
