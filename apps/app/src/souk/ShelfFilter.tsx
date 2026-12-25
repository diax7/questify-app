import type { MessageKey } from "@questify/shared";
import { Choices } from "#src/components/Choices.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

const SECTIONS: Readonly<Record<string, MessageKey>> = {
  featured: "rewards.section.featured",
  merch: "rewards.section.merch",
  food: "rewards.section.food",
  experiences: "rewards.section.experiences",
};

/** The name of a shelf; one a newer server adds goes by its own key. */
export function useShelfName(): (section: string) => string {
  const { t } = useI18n();
  return (section) => {
    const key = Object.hasOwn(SECTIONS, section) ? SECTIONS[section] : undefined;
    return key === undefined ? section : t(key);
  };
}

/** Every shelf of the shop. */
export const ALL = "";

/** Which shelves are shown: all of them, or one. A shop with one shelf has nothing to choose. */
export function ShelfFilter({
  sections,
  chosen,
  onChoose,
}: Readonly<{
  sections: readonly string[];
  chosen: string;
  onChoose: (id: string) => void;
}>) {
  const { t } = useI18n();
  const nameOf = useShelfName();
  if (sections.length < 2) return null;
  const choices = [
    { id: ALL, label: t("shop.all") },
    ...sections.map((id) => ({ id, label: nameOf(id) })),
  ];
  return <Choices choices={choices} chosen={chosen} onChoose={onChoose} label={t("nav.rewards")} />;
}
