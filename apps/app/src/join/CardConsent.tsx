import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, type MessageKey } from "@questify/shared";
import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import type { JoinCard, NameNotice } from "#src/join/join-api.ts";

/** The full name as one line of the list: whose eyes it is for. */
const FULL_NAME = {
  staff: "arrival.fullNameStaff",
  everyone: "arrival.fullNameEveryone",
} as const satisfies Record<NameNotice["audience"], MessageKey>;

/**
 * A card that says something else than before comes into view: the next tap says yes to what stands there now. Who will see
 * the full name can change without a new version of the card.
 */
function useShowsChange(card: JoinCard) {
  const part = useRef<View>(null);
  const says = JSON.stringify(card);
  const known = useRef(says);
  const bring = useBring();
  useEffect(() => {
    if (known.current === says) return;
    known.current = says;
    if (part.current !== null) bring(part.current);
  }, [says, bring]);
  return part;
}

/**
 * What the organizer will see (FR-121, PD-17), as the card in force says it, and before the rest, when the event shows
 * full names, who will see the player's (FR-1842). It is always open: the join sends back what was read here.
 */
export function CardConsent({
  card,
  asksName,
}: Readonly<{
  card: JoinCard;
  /** The card has a field for the full name, and the server's own sentence stands there. */
  asksName: boolean;
}>) {
  const { t, language } = useI18n();
  const part = useShowsChange(card);
  const whose = ({ audience, text }: NameNotice) =>
    asksName ? t(FULL_NAME[audience]) : text[language];
  const lines = [
    ...(card.nameNotice === null ? [] : [whose(card.nameNotice)]),
    ...card.receives.map((item) => item[language]),
  ];
  return (
    <View ref={part} collapsable={false}>
      <Card tone="plain" style={s.card}>
        <View style={s.head}>
          <View style={s.lead}>
            <Ionicons name="eye-outline" size={21} color={c.leather} aria-hidden />
          </View>
          <AppText variant="label" accessibilityRole="header" style={s.title}>
            {card.title[language]}
          </AppText>
        </View>
        <View style={s.lines}>
          {lines.map((line) => (
            <View key={line} style={s.line}>
              <View style={s.dot} />
              <AppText style={s.text}>{line}</AppText>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  card: { gap: 4, paddingVertical: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 32 },
  lead: { width: 32, alignItems: "center" },
  title: { flex: 1, fontSize: 15, lineHeight: 23 },
  lines: { gap: 4, paddingStart: 44 },
  line: { flexDirection: "row", gap: 9 },
  dot: { width: 5, height: 5, marginTop: 9, borderRadius: 3, backgroundColor: c.edge },
  text: { flexShrink: 1, fontSize: 14, lineHeight: 22 },
});
