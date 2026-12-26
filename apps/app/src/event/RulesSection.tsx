import type { Language, OfficialRules } from "@questify/shared";
import { AppText } from "#src/components/AppText.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** The event's official rules, written in the app (FR-1707, ADR-165): Questify's fixed part, then the organizer's. */
export function RulesSection({
  rules,
  language,
}: Readonly<{ rules: OfficialRules; language: Language }>) {
  const { t } = useI18n();
  const own = rules.text[language] ?? rules.text[language === "ar" ? "en" : "ar"];
  return (
    <>
      <AppText variant="title">{t("info.rules")}</AppText>
      {(rules.block?.[language] ?? []).map((line) => (
        <AppText key={line}>{line}</AppText>
      ))}
      {own === null ? null : (
        <>
          <AppText variant="label">{t("rules.organizerText")}</AppText>
          <AppText own>{own}</AppText>
        </>
      )}
    </>
  );
}
