import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c } from "@questify/shared";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Section } from "#src/components/Card.tsx";
import { Rows } from "#src/components/Row.tsx";
import { Failed } from "#src/components/StateView.tsx";
import { faqFrom, type FaqItem } from "#src/help/faq.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Fold } from "#src/motion/Fold.tsx";
import { useRead } from "#src/questify/use-read.ts";

/** One question, closed until it is asked. */
export function Question({
  item: { question, answer },
  first = false,
}: Readonly<{
  item: Pick<FaqItem, "question" | "answer">;
  /** Open from the start, for one that has nothing beside it to choose from. */
  first?: boolean;
}>) {
  const [open, setOpen] = useState(first);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen((now) => !now)}
        style={({ pressed }) => [s.row, pressed && s.pressed]}
      >
        <AppText variant="label" style={s.question}>
          {question}
        </AppText>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={18}
          color={c.leather}
          aria-hidden
        />
      </Pressable>
      <Fold open={open}>
        <AppText own style={s.answer}>
          {answer}
        </AppText>
      </Fold>
    </View>
  );
}

/**
 * The common questions an admin wrote (FR-1782), under the ways to ask. Nothing shows while they load or when there are
 * none.
 */
export function Faq() {
  const { t, language } = useI18n();
  const { data, failed, retry, retrying } = useRead(async () => {
    const answer = await api.session.request({ method: "GET", path: "/v1/help" });
    return answer.kind === "ok" ? (faqFrom(answer.body, language) ?? null) : null;
  }, [language]);
  if (data === null && failed)
    return (
      <Section title={t("faq.title")}>
        <Failed size="section" onRetry={retry} busy={retrying} />
      </Section>
    );
  if (data === null || data.length === 0) return null;
  return (
    <Section title={t("faq.title")}>
      <Rows>
        {data.map((item) => (
          <Question key={item.id} item={item} />
        ))}
      </Rows>
    </Section>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  pressed: { backgroundColor: c.page },
  question: { flex: 1, fontSize: 16, lineHeight: 26 },
  answer: { paddingHorizontal: 16, paddingBottom: 16 },
});
