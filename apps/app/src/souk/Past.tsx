import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, formatNumber } from "@questify/shared";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import type { MyRedemption, ShopView } from "#src/event/shop-api.ts";
import { PAGE } from "#src/event/stage.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { Fold } from "#src/motion/Fold.tsx";
import { sounds } from "#src/platform/sound.ts";
import { BESIDE, cellOf } from "#src/souk/cells.ts";
import { LaneTicket } from "#src/souk/LaneTicket.tsx";
import { Paper, Perforation } from "#src/souk/Paper.tsx";
import { picturedOf } from "#src/souk/pictured.ts";
import { PrizePicture } from "#src/souk/PrizePicture.tsx";
import { useEnd } from "#src/souk/use-ticket-words.ts";

type Used = Readonly<{ mine: MyRedemption; view: ShopView }>;

/** What is left of a used ticket: a torn slip of its paper. With `open` it stands for several, and unfolds them. */
function Stub({
  mine,
  view,
  title,
  under,
  open,
  onPress,
}: Used &
  Readonly<{ title: string; under?: string; open?: boolean | undefined; onPress: () => void }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  const alone = open === undefined;
  const sealed = alone && mine.status === "handed_over";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={alone ? t("market.pass") : undefined}
      aria-expanded={open}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={({ pressed }) => [s.stub, pressed && s.pressed]}
    >
      <Paper used style={s.paper}>
        <View style={s.photo}>
          <PrizePicture eventId={eventId} prize={picturedOf(mine, view)} width={40} height={40} />
        </View>
        <View style={s.words}>
          <AppText variant="label" numberOfLines={3} style={s.title}>
            {title}
          </AppText>
          {under === undefined ? null : (
            <AppText muted numberOfLines={2} style={s.under}>
              {under}
            </AppText>
          )}
        </View>
        {alone ? null : (
          <Ionicons
            name={open ? "chevron-up" : "chevron-down"}
            size={20}
            color={c.brassInk}
            aria-hidden
          />
        )}
      </Paper>
      <Perforation along="down" torn holes={5} />
      {sealed ? (
        <View pointerEvents="none" style={s.seal}>
          <Art name="check" size={SEAL} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** The only used ticket: its slip opens it. */
function Single({ mine, view, onPress }: Used & Readonly<{ onPress: () => void }>) {
  const { language } = useI18n();
  const under = useEnd(mine, view);
  return (
    <Stub
      mine={mine}
      view={view}
      title={textIn(mine.name, language)}
      under={under}
      onPress={onPress}
    />
  );
}

/** The used tickets, at the end of the lane: a single one as its torn slip, several behind the slip of the last pickup. */
export function Past({
  past,
  view,
  now,
  width,
  onOpen,
}: Readonly<{
  /** The one that ended last first. */
  past: readonly MyRedemption[];
  view: ShopView;
  now: number;
  /** The room between the sides of the page. */
  width: number;
  onOpen: (mine: MyRedemption) => void;
}>) {
  const { t, language } = useI18n();
  const [open, setOpen] = useState(false);
  // One that was given back or ran out was never in the player's hands.
  const last = past.find(({ status }) => status === "handed_over") ?? past[0];
  if (last === undefined) return <View style={s.end} />;
  const cell = { width: cellOf(width) };
  const count = formatNumber(past.length, language);
  return (
    <View style={s.past}>
      <View style={cell}>
        {past.length === 1 ? (
          <Single mine={last} view={view} onPress={() => onOpen(last)} />
        ) : (
          <Stub
            mine={last}
            view={view}
            title={t("market.history", { count })}
            open={open}
            onPress={() => setOpen(!open)}
          />
        )}
      </View>
      {past.length === 1 ? null : (
        <Fold open={open}>
          <View style={s.used}>
            {past.map((mine) => (
              <View key={mine.id} style={cell}>
                <LaneTicket
                  mine={mine}
                  view={view}
                  now={now}
                  tear="torn"
                  onPress={() => onOpen(mine)}
                />
              </View>
            ))}
          </View>
        </Fold>
      )}
    </View>
  );
}

const SEAL = 28;
const s = StyleSheet.create({
  end: { height: 30 },
  past: { paddingHorizontal: PAGE, paddingTop: 10, paddingBottom: 30 },
  used: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: BESIDE,
    rowGap: 12,
    paddingVertical: 14,
  },
  stub: { boxShadow: "0 6px 12px #12080380", borderRadius: 14 },
  pressed: { transform: [{ scale: 0.985 }] },
  paper: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 9,
    paddingStart: 11,
    paddingEnd: SEAL,
    borderTopStartRadius: 14,
    borderBottomStartRadius: 14,
    borderTopEndRadius: 6,
    borderBottomEndRadius: 6,
    borderEndWidth: 0,
  },
  photo: {
    overflow: "hidden",
    borderRadius: 9,
    borderWidth: 1,
    borderColor: c.rule,
    opacity: 0.8,
  },
  words: { flex: 1, gap: 1 },
  title: { fontSize: 16, lineHeight: 23 },
  under: { fontSize: 13, lineHeight: 19 },
  // Half over the torn edge, as on the ticket itself.
  seal: { position: "absolute", top: 0, bottom: 0, end: -SEAL / 2, justifyContent: "center" },
});
