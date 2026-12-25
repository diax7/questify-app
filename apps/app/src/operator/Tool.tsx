import type { ReactNode } from "react";
import type { ArtName } from "#src/art/registry.ts";
import { Loaded } from "#src/components/Loaded.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { useTrouble, type Trouble } from "#src/operator/use-answer.tsx";
import { useRead, type Read } from "#src/questify/use-read.ts";

type Page<T> = Readonly<{ kind: "page"; page: T }>;

/** What a tool works with, or the server's words for why this operator has none now (an ability the owner took back). */
export type ToolPage<T> = Page<T> | Readonly<{ kind: "off"; why: string }>;

/** Reads what a tool works with. A removed operator leaves operator mode (FR-905). */
export function useTool<T>(
  ask: (eventId: string) => Promise<Page<T> | Trouble>,
): Read<ToolPage<T>> {
  const { eventId } = useOperator();
  const trouble = useTrouble();
  return useRead<ToolPage<T>>(async () => {
    const answer = await ask(eventId);
    if ("page" in answer) return answer;
    const result = trouble(answer);
    return result?.look === "red" ? { kind: "off", why: result.word } : null;
  }, [eventId]);
}

/** The page's own data, for what stands outside `Tool`, such as the button at the bottom. */
export const pageOf = <T,>({ data }: Read<ToolPage<T>>): T | null =>
  data?.kind === "page" ? data.page : null;

/** A tool with what it works with; before that its outline, its failure, or why it has nothing. */
export function Tool<T>({
  read,
  art,
  rows = 4,
  outline,
  children,
}: Readonly<{
  read: Read<ToolPage<T>>;
  /** The picture beside the server's words. */
  art: ArtName;
  rows?: number;
  outline?: ReactNode;
  children: (page: T) => ReactNode;
}>) {
  return (
    <Loaded read={read} rows={rows} outline={outline}>
      {(data) =>
        data.kind === "off" ? <StateView art={art} title={data.why} /> : children(data.page)
      }
    </Loaded>
  );
}
