"use client";

import {
  BAR_PROTECTED,
  eventDock,
  playerTabs,
  type EventDockItem,
  type EventLayout,
  type Language,
  type LayoutList,
  type PlayerTab,
} from "@questify/shared";
import { useDesign } from "#src/components/design/DesignDraft.tsx";
import styles from "#src/components/design/design.module.css";
import { FeatureSwitch, Lock, OffChip, featureOnIn } from "#src/components/design/OffChip.tsx";
import { OrderList, type FixedItem, type OrderItem } from "#src/components/design/OrderList.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { TAB_ART } from "#src/lib/art-meaning.ts";
import { WEB_ART, type WebArtName } from "#src/lib/art-names.ts";
import { BAR_NAMES, inLayout, nameInBar } from "#src/lib/design-draft.ts";
import { directionOf } from "#src/lib/language.ts";
import { applyTabOrder, barPlaces, movableTabs, moveTo, setShown } from "#src/lib/layout-editor.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { FieldGroup } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";

const HOME = { screen: "home" } as const;

/** The pictures of the places; Scan is a button with a sign. */
const PICTURES: Readonly<Record<Exclude<EventDockItem, "scan">, WebArtName>> = {
  index: TAB_ART.event,
  quests: TAB_ART.quests,
  map: TAB_ART.map,
  rewards: TAB_ART.rewards,
};

function DockItem({ item, spoken }: Readonly<{ item: EventDockItem; spoken: Language }>) {
  const { draft } = useDesign();
  return (
    <span className={styles.dockItem}>
      {item === "scan" ? (
        <span className={styles.scan}>
          <Icon name="scan" />
        </span>
      ) : (
        <img src={WEB_ART[PICTURES[item]]} alt="" width={36} height={36} />
      )}
      <span>{nameInBar(draft, spoken, BAR_NAMES[item])}</span>
    </span>
  );
}

/**
 * The bar as the app draws it, in the language and the reading direction the live phone is switched to: Scan always in the
 * middle, the map beside the quests, the names the event gave them.
 */
export function Dock() {
  const { source, draft, phone } = useDesign();
  const { order, hidden } = draft.layout.bar;
  const shown = order.filter((tab) => !hidden.includes(tab));
  const spoken = phone.language;
  return (
    <div className={styles.dock} lang={spoken} dir={directionOf(spoken)} aria-hidden="true">
      {eventDock(featureOnIn(source), shown).map((item) => (
        <DockItem key={item} item={item} spoken={spoken} />
      ))}
    </div>
  );
}

/** Every place of the bar, in the bar's own order. */
export function useBarPlaces(): readonly EventDockItem[] {
  const { source, draft } = useDesign();
  return barPlaces(featureOnIn(source), draft.layout.bar);
}

/** The bar at the bottom of the app (FR-1750): the bar itself, then its places in the same order, three of which move. */
export function BarOrder() {
  const { language, source, draft, change } = useDesign();
  const t = useTranslator(language);
  const on = featureOnIn(source);
  const tabs = movableTabs(draft.layout.bar);
  const arrange = (next: (tabs: LayoutList<PlayerTab>) => LayoutList<PlayerTab>) =>
    change(
      inLayout((layout): EventLayout => ({
        ...layout,
        bar: applyTabOrder(layout.bar, next(movableTabs(layout.bar))),
      })),
      HOME,
    );
  const rowOf = (key: EventDockItem): OrderItem<EventDockItem> | FixedItem<EventDockItem> => {
    const title = nameInBar(draft, language, BAR_NAMES[key]);
    if (key === "scan") return { key, title, fixed: <Lock says={t("layout.alwaysShown")} /> };
    if (key === "map") {
      // Plain, unlike the others' chip: the way to its feature stands in the same row.
      const off = on("maps") ? undefined : <Badge>{t("studio.state.off")}</Badge>;
      return { key, title, note: off, fixed: <FeatureSwitch /> };
    }
    return {
      key,
      title,
      shown: !tabs.hidden.includes(key),
      locked: BAR_PROTECTED.has(key),
      note: <OffChip off={playerTabs(on, [key]).length === 0} />,
    };
  };
  return (
    <FieldGroup legend={t("layout.bar")}>
      <Dock />
      <OrderList
        label={t("layout.bar")}
        items={useBarPlaces().map(rowOf)}
        open={null}
        edit={() => undefined}
        show={(tab, shown) =>
          tab !== "map" && arrange((now) => setShown(now, tab, shown, BAR_PROTECTED))
        }
        move={(tab, place) => tab !== "map" && arrange((now) => moveTo(now, tab, place))}
      />
    </FieldGroup>
  );
}
