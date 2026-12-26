import { EXPEDITION as c } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { AppText } from "#src/components/AppText.tsx";
import { Row } from "#src/components/Row.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { localIn } from "#src/event/home-content.ts";
import { useOpenLink } from "#src/event/HomeBlocks.tsx";
import { partViews, type PartView } from "#src/event/info-page.ts";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { BoardPage, Notice } from "#src/places/Board.tsx";

/** The lines of a list, each behind a small brass mark. */
const ListPart = ({ items }: Readonly<{ items: readonly string[] }>) => (
  <View style={[s.words, s.list]}>
    {items.map((item, at) => (
      // The items are plain lines with no id and keep their order, so the position is their identity.
      // oxlint-disable-next-line react/no-array-index-key
      <View key={`${at}:${item}`} style={s.item}>
        <View style={s.mark} />
        <AppText own style={s.line}>
          {item}
        </AppText>
      </View>
    ))}
  </View>
);

/** One part of what the organizer wrote. A picture that cannot be had leaves nothing behind. */
function Part({ part }: Readonly<{ part: PartView }>) {
  const { eventId } = useEvent();
  const openLink = useOpenLink();
  switch (part.kind) {
    case "heading":
      return (
        <AppText own variant="title" accessibilityRole="header" style={[s.words, s.heading]}>
          {part.text}
        </AppText>
      );
    case "text":
      return (
        <AppText own style={s.words}>
          {part.text}
        </AppText>
      );
    case "list":
      return <ListPart items={part.items} />;
    case "image":
      return (
        <View style={s.words}>
          <OrganizerImage
            eventId={eventId}
            imageId={part.image}
            label={part.alt}
            style={s.picture}
          />
        </View>
      );
    default:
      return <Row whole icon="globe-outline" title={part.label} onPress={() => openLink(part)} />;
  }
}

/** The organizer's one extra page (FR-1835): a long paper on the event's board, with what they wrote in their order. */
export function OrganizerPage() {
  const { t, language } = useI18n();
  const { eventId, layout } = useEvent();
  const { page } = layout.content;
  const parts = page === null ? [] : partViews(page, language);
  if (page === null || parts.length === 0)
    return (
      <BoardPage title="">
        <StateView
          pose="lost"
          title={t("customPage.unavailable")}
          action={{
            label: t("town.aboutEvent"),
            onPress: () => router.replace(`/event/${eventId}/info`),
          }}
        />
      </BoardPage>
    );
  return (
    <BoardPage title={localIn(page.title, language)}>
      <Notice studs={2}>
        <View style={s.paper}>
          {parts.map((part, at) => (
            // The parts have no id and keep their order, so the position is their identity.
            // oxlint-disable-next-line react/no-array-index-key
            <Part key={`${at}:${part.kind}`} part={part} />
          ))}
        </View>
      </Notice>
    </BoardPage>
  );
}

const s = StyleSheet.create({
  paper: { gap: 14, paddingTop: 22, paddingBottom: 14 },
  words: { marginHorizontal: 20 },
  heading: { fontSize: 20, lineHeight: 30, marginTop: 6 },
  list: { gap: 8 },
  item: { flexDirection: "row", gap: 12 },
  mark: {
    width: 7,
    height: 7,
    marginTop: 10,
    borderRadius: 1.5,
    backgroundColor: c.gold,
    transform: [{ rotate: "45deg" }],
  },
  line: { flex: 1 },
  picture: { width: "100%", aspectRatio: 16 / 9, borderRadius: 4 },
});
