import type { StyleProp, ViewStyle } from "react-native";
import { useSignal } from "#src/api/signal.ts";
import { Card } from "#src/components/Card.tsx";
import { useSaysLost } from "#src/components/SignalStrip.tsx";
import { Failed } from "#src/components/StateView.tsx";
import type { Together } from "#src/questify/together.ts";

/**
 * The one failure of a page that is read in several parts (PG-20): what was read stays, and one button reads the rest. It
 * says itself that the connection is gone, so the strip under the header does not say it again.
 */
export function MissingCard({
  read: { missing, retry, retrying },
  style,
}: Readonly<{
  read: Pick<Together, "missing" | "retry" | "retrying">;
  style?: StyleProp<ViewStyle>;
}>) {
  const lost = useSignal() === "lost";
  useSaysLost(missing && lost);
  return missing ? (
    <Card style={style}>
      <Failed size="section" onRetry={retry} busy={retrying} />
    </Card>
  ) : null;
}
