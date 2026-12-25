import { useEffect, useState } from "react";

/** True once this has stood for `ms`: a wait, not a movement, so it is the same with Reduce Motion. */
export function useLate(ms: number): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return late;
}
