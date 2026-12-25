import { ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";
import styles from "#src/ui/surface.module.css";

/** A number that waits for someone. Its meaning is read out; the digits alone would say nothing to a screen reader. */
export function Waiting({ count, says }: Readonly<{ count: number; says: string }>) {
  return count <= 0 ? null : (
    <span className={styles.waiting}>
      <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
      <ScreenReaderOnly>{says}</ScreenReaderOnly>
    </span>
  );
}

export type PageTab = Readonly<{
  href: string;
  label: string;
  current: boolean;
  /** How many things on that page wait for the organizer, and the words for it. */
  waiting?: Readonly<{ count: number; says: string }> | undefined;
}>;

/**
 * The sister pages of one menu link (Quests, Community, QR codes) as links in a row. The event's frame and the console's
 * make it from their lists of pages, and `PageHeader` draws it under the title (`PageTabsScope`); no page draws its own.
 */
export function PageTabs({ label, tabs }: Readonly<{ label: string; tabs: readonly PageTab[] }>) {
  return tabs.length < 2 ? null : (
    <Tabs
      label={label}
      items={tabs.map((tab) => ({
        key: tab.href,
        href: tab.href,
        current: tab.current,
        label:
          tab.waiting === undefined ? (
            tab.label
          ) : (
            <>
              {tab.label}
              <Waiting {...tab.waiting} />
            </>
          ),
      }))}
    />
  );
}
