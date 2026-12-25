import type { ReactNode } from "react";
import { useSignal } from "#src/api/signal.ts";
import { Failed } from "#src/components/StateView.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";
import type { Read } from "#src/questify/use-read.ts";

/**
 * What a read has to show: its outline the first time, then its data for as long as there is any, and the way on when
 * there is none. A read that fails later changes nothing here: the strip under the header says that the connection is
 * gone. `outline` replaces the outline of a list for a page that looks different.
 */
export function Loaded<T>({
  read,
  children,
  rows = 4,
  outline,
  size = "page",
}: Readonly<{
  read: Pick<Read<T>, "data" | "failed" | "retry" | "retrying">;
  children: (data: T) => ReactNode;
  rows?: number;
  outline?: ReactNode;
  size?: "page" | "section";
}>) {
  // With no connection a first read has nothing to wait for: the page says so at once and goes on by itself.
  const lost = useSignal() === "lost";
  if (read.data !== null) return <>{children(read.data)}</>;
  if (read.failed || lost) return <Failed onRetry={read.retry} busy={read.retrying} size={size} />;
  return <>{outline ?? <ListSkeleton rows={rows} />}</>;
}
