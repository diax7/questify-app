"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useGrown } from "#src/components/organizer/use-grown.ts";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { clockIn } from "#src/lib/clock.ts";
import type { PagedList } from "#src/lib/use-pages.ts";
import { Button } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Late } from "#src/ui/Late.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

/**
 * What stands around the rows of a `usePages` list: their shape while they are on the way, the failure in their place, how
 * old they are when a newer answer did not come, `empty` when there are none, and the button for more. The first row that
 * a press on it brings takes the focus, so the button may go without taking it along.
 */
export function EventList<Row extends Readonly<{ id: string }>, Extra>({
  language,
  list,
  empty,
  children,
}: Readonly<{
  language: Language;
  list: PagedList<Row, Extra>;
  empty: ReactNode;
  /** The `List` with the rows. */
  children: ReactNode;
}>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const refuse = useRefusal(language);
  const { pages, more, growing, reload } = list;
  const count = pages.kind === "ready" ? pages.rows.length : 0;
  const { box, came } = useGrown(count);
  if (pages.kind === "loading") {
    return <Skeleton label={t("common.loading")} />;
  }
  if (pages.kind === "failed") {
    return <Failed language={language} retry={reload} />;
  }
  const grow = async (ask: NonNullable<typeof more>) => {
    const result = await ask();
    if (result?.ok === true) {
      came(count);
    } else if (result !== null) {
      refuse(result);
    }
  };
  return (
    <>
      {pages.late ? (
        <Late language={language} time={clockIn(pages.at, zone)} retry={reload} />
      ) : null}
      {count === 0 ? empty : <div ref={box}>{children}</div>}
      {more === null ? null : (
        <Button disabled={growing} aria-busy={growing} onClick={() => void grow(more)}>
          {t("tickets.more")}
        </Button>
      )}
    </>
  );
}
