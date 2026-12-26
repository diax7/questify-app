"use client";

import { formatNumber, type ChangeSetSummary, type Language } from "@questify/shared";
import { useState } from "react";
import { Changes, type Ticks } from "#src/components/history/Changes.tsx";
import styles from "#src/components/history/history.module.css";
import { SetState } from "#src/components/history/SetState.tsx";
import { useReview } from "#src/components/history/use-review.ts";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { useTelling } from "#src/components/use-telling.ts";
import { readChangeSet, readyIds } from "#src/lib/change-sets.ts";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Muted } from "#src/ui/Feedback.tsx";

/** What of a set is ticked: everything that can be applied, until somebody takes one out. */
function useTicks(ready: readonly string[]) {
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const chosen = ready.filter((id) => !out.has(id));
  const ticks: Ticks = {
    on: (id) => chosen.includes(id),
    turn: (id) =>
      setOut((now) => {
        const next = new Set(now);
        if (!next.delete(id)) {
          next.add(id);
        }
        return next;
      }),
  };
  return { chosen, ticks };
}

/**
 * One set of prepared changes (FR-1034, FR-1035): every item with what it changes and whether it still can, the ones that
 * can already ticked. Applying asks first and lists them; closing applies nothing.
 */
export function ReviewDrawer({
  language,
  api,
  set,
  close,
  done,
}: Readonly<{
  language: Language;
  /** The event's address in the API. */
  api: string;
  set: ChangeSetSummary;
  close: () => void;
  /** Says something once the drawer is shut. */
  done: (says: string) => void;
}>) {
  const telling = useTelling(language, api);
  const { t } = telling;
  const path = `${api}/change-sets/${set.id}`;
  const read = useEventRead(path, readChangeSet, api);
  const items = read.state.kind === "ready" ? read.state.value.items : [];
  const open = set.status === "open";
  const ready = open ? readyIds(items) : [];
  const { chosen, ticks } = useTicks(ready);
  const review = useReview(language, path, done);
  /** After an apply the panel starts over: what was pressed may have nothing left to do. */
  const [round, setRound] = useState(0);
  const { ask, dialog } = useConfirmation(language);
  const askToApply = () =>
    ask({
      title: t("changeSets.applyTitle"),
      body: t("changeSets.applyBody"),
      facts: <Changes telling={telling} items={items.filter(({ id }) => chosen.includes(id))} />,
      confirmLabel: t("changeSets.applyConfirm"),
      run: () => void review.apply(chosen).then(() => setRound((before) => before + 1)),
    });
  const askToClose = () =>
    ask({
      title: t("changeSets.closeTitle"),
      body: t("changeSets.closeBody"),
      confirmLabel: t("changeSets.closeConfirm"),
      tone: "danger",
      run: review.close,
    });
  return (
    <Drawer
      language={language}
      title={t("changeSets.items", { count: formatNumber(set.items, language) })}
      state={<SetState language={language} status={set.status} />}
      menu={[
        open && {
          label: t("changeSets.close"),
          icon: "close",
          danger: true,
          select: askToClose,
        },
      ]}
      busy={review.busy}
      about={`${set.id} ${round}`}
      close={close}
      foot={
        ready.length === 0 ? undefined : (
          <>
            <span className={styles.chosen}>
              <Muted as="span">
                {t("changeSets.selected", { count: formatNumber(chosen.length, language) })}
              </Muted>
            </span>
            <Button
              changes
              variant="primary"
              disabled={review.busy || chosen.length === 0}
              aria-busy={review.busy}
              onClick={askToApply}
            >
              {t("changeSets.apply")}
            </Button>
          </>
        )
      }
    >
      <Awaited language={language} read={read}>
        <Changes telling={telling} items={items} ticks={open ? ticks : undefined} />
      </Awaited>
      {dialog}
    </Drawer>
  );
}
