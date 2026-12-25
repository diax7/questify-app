import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { useLive } from "#src/event/LiveContext.tsx";

/**
 * The server's time while a person looks at the screen: by the second where something counts down, else twice a minute, so
 * that words such as "2 days" stay true. It rests while another screen is in front, and is right again at once after that.
 */
export function useClock(pace: "second" | "minute" = "minute"): number {
  const { clockOffsetMs } = useLive();
  const focused = useIsFocused();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!focused) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), pace === "second" ? 1000 : 30_000);
    return () => clearInterval(timer);
  }, [focused, pace]);
  return now + clockOffsetMs;
}
