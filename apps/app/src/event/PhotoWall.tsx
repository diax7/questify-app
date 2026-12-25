import { EXPEDITION as c } from "@questify/shared";
import { useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  useWindowDimensions,
  View,
} from "react-native";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Section } from "#src/components/Card.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { dropPhotosOf } from "#src/event/home-reads.ts";
import type { WallPhoto } from "#src/event/photo-wall-api.ts";
import { Slider } from "#src/event/Slider.tsx";
import { PAGE, WIDE_FROM } from "#src/event/stage.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { BlockButton } from "#src/questify/BlockButton.tsx";
import { ReportButton } from "#src/questify/ReportButton.tsx";

/**
 * The player's choice for one photo (T-504b, ADR-084's per-photo choice): its words name both places the photo can
 * appear, the big screen and the app's photo wall (plan section 7, M4). Off by default.
 */
export function OnScreenSwitch({
  on,
  disabled,
  label,
  onChange,
}: Readonly<{
  on: boolean;
  disabled: boolean;
  /** Names the photo when more than one switch shows; the plain wording otherwise. */
  label?: string | undefined;
  onChange: (on: boolean) => void;
}>) {
  const { t } = useI18n();
  const name = label ?? t("photoWall.switch");
  return (
    <View style={s.choice}>
      <AppText style={s.words}>{name}</AppText>
      <Switch
        accessibilityLabel={name}
        value={on}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: c.rule, true: c.pine }}
      />
    </View>
  );
}

/** Whose photo it is, with Report (the store's way to report what players made) and Block; neither on one's own. */
function Under({ photo, onBlocked }: Readonly<{ photo: WallPhoto; onBlocked: () => void }>) {
  const { t } = useI18n();
  const { state } = usePlayer();
  const me = state.status === "signed_in" ? state.me?.username : undefined;
  const mine = me !== undefined && photo.username === me;
  return (
    <>
      {photo.username === null ? null : (
        <AppText variant="label" style={s.by}>
          {t("photoWall.photoBy", { name: photo.username })}
        </AppText>
      )}
      {mine ? null : (
        <View key={photo.mediaId} style={s.actions}>
          <ReportButton subject={{ kind: "media", targetId: photo.mediaId }} />
          {photo.username === null ? null : (
            <BlockButton username={photo.username} onChange={(blocked) => blocked && onBlocked()} />
          )}
        </View>
      )}
    </>
  );
}

/** The photos one by one, as large as the sheet: the finger or the dots turn to the next one. */
function Viewer({
  photos,
  start,
  onBlocked,
}: Readonly<{ photos: readonly WallPhoto[]; start: number; onBlocked: (name: string) => void }>) {
  const { t } = useI18n();
  const [at, setAt] = useState(start);
  const shown = photos[at];
  return (
    <>
      <Slider
        auto={false}
        count={photos.length}
        start={start}
        onChange={setAt}
        slide={(index) => (
          <Image
            source={{ uri: photos[index]?.url }}
            accessibilityLabel={t("town.photoOf", { n: index + 1, total: photos.length })}
            resizeMode="contain"
            // Android would unpack every photo at its full size first.
            resizeMethod="resize"
            style={s.large}
          />
        )}
      />
      {shown === undefined ? null : (
        <Under photo={shown} onBlocked={() => onBlocked(shown.username ?? "")} />
      )}
    </>
  );
}

/**
 * The event's photo wall on Home (T-504b, FR-637): the photos the team picked for the big screen, from players who allowed
 * it, without the players this player blocked (STORE_COMPLIANCE 1.2). A tap opens one large.
 */
export function PhotoWall({
  eventId,
  photos,
}: Readonly<{ eventId: string; photos: readonly WallPhoto[] }>) {
  const { t } = useI18n();
  const onPhone = useWindowDimensions().width < WIDE_FROM;
  const [open, setOpen] = useState<number | null>(null);
  const [first, setFirst] = useState(0);
  const look = (at: number) => {
    setFirst(at);
    setOpen(at);
  };
  const close = () => setOpen(null);
  return (
    <Section title={t("photoWall.title")}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[s.strip, onPhone && s.toTheEdge]}
        contentContainerStyle={[s.photos, onPhone && s.fromTheEdge]}
      >
        {photos.map((photo, at) => (
          <Pressable
            key={photo.mediaId}
            accessibilityRole="button"
            accessibilityLabel={t("town.photoOf", { n: at + 1, total: photos.length })}
            onPress={() => look(at)}
            style={({ pressed }) => [s.frame, pressed && s.pressed]}
          >
            <Image
              source={{ uri: photo.smallUrl ?? photo.url }}
              resizeMode="cover"
              resizeMethod="resize"
              style={s.small}
            />
          </Pressable>
        ))}
      </ScrollView>
      <Sheet visible={open !== null} compact title={t("photoWall.title")} onClose={close}>
        <Viewer
          key={`${first}:${photos.length}`}
          photos={photos}
          start={Math.min(first, photos.length - 1)}
          onBlocked={(name) => {
            close();
            dropPhotosOf(eventId, name);
          }}
        />
      </Sheet>
    </Section>
  );
}

const SMALL = 112;

const s = StyleSheet.create({
  choice: { flexDirection: "row", alignItems: "center", gap: 12 },
  words: { flex: 1 },
  strip: { marginVertical: -6 },
  photos: { gap: 10, paddingVertical: 6 },
  // On a phone the photos run out of the screen, so one sees that there are more.
  toTheEdge: { marginHorizontal: -PAGE },
  fromTheEdge: { paddingHorizontal: PAGE },
  // A photo as it hangs on the wall: a white edge around it.
  frame: {
    padding: 4,
    borderRadius: 16,
    backgroundColor: c.ivory,
    boxShadow: "0 3px 10px #81572026",
  },
  pressed: { transform: [{ scale: 0.96 }] },
  small: { width: SMALL, height: SMALL, borderRadius: 12, backgroundColor: c.page },
  large: { width: "100%", aspectRatio: 1, borderRadius: 16, backgroundColor: c.page },
  by: { textAlign: "center" },
  actions: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8 },
});
