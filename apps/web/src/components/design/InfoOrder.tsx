"use client";

import { INFO_PROTECTED, infoSections, type InfoSection, type LayoutList } from "@questify/shared";
import { InfoWords } from "#src/components/design/ContentPanels.tsx";
import { useDesign } from "#src/components/design/DesignDraft.tsx";
import { OffChip, featureOnIn } from "#src/components/design/OffChip.tsx";
import { OrderList, type Opened, type OrderItem } from "#src/components/design/OrderList.tsx";
import { INFO_WRITTEN } from "#src/components/InfoContentEditor.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { inLayout } from "#src/lib/design-draft.ts";
import { isUnwritten } from "#src/lib/home-content-editor.ts";
import { moveTo, setShown } from "#src/lib/layout-editor.ts";
import { FieldGroup } from "#src/ui/Field.tsx";

/** The event's page of facts: its sections in order, with the words of the three the organizer writes (FR-1835). */
export function InfoOrder({ open, edit }: Opened) {
  const { language, source, draft, change } = useDesign();
  const t = useTranslator(language);
  const on = featureOnIn(source);
  const { info, content } = draft.layout;
  const arrange = (next: (info: LayoutList<InfoSection>) => LayoutList<InfoSection>) =>
    change(
      inLayout((layout) => ({ ...layout, info: next(layout.info) })),
      { screen: "info" },
    );
  const items = info.order.map((section): OrderItem<InfoSection> => ({
    key: section,
    title: t(`layout.info.${section}.title`),
    shown: !info.hidden.includes(section),
    locked: INFO_PROTECTED.has(section),
    note: <OffChip off={infoSections(on, [section]).length === 0} />,
    empty: isUnwritten(section, content),
    editor: INFO_WRITTEN.some((written) => written === section) ? (
      <InfoWords section={section} />
    ) : undefined,
  }));
  return (
    <FieldGroup legend={t("layout.info")}>
      <OrderList
        label={t("layout.info")}
        items={items}
        open={open}
        edit={edit}
        show={(section, shown) => arrange((now) => setShown(now, section, shown, INFO_PROTECTED))}
        move={(section, place) => arrange((now) => moveTo(now, section, place))}
      />
    </FieldGroup>
  );
}
