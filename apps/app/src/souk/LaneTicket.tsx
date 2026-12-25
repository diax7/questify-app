import { EXPEDITION as c, joinList } from "@questify/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import type { MyRedemption, ShopView } from "#src/event/shop-api.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { sounds } from "#src/platform/sound.ts";
import { picturedOf } from "#src/souk/pictured.ts";
import type { Tear } from "#src/souk/tear.ts";
import { Ticket } from "#src/souk/Ticket.tsx";
import { TicketFace } from "#src/souk/TicketFace.tsx";
import { endOf, useSmallPiece } from "#src/souk/use-ticket-words.ts";

type Shown = Readonly<{ mine: MyRedemption; view: ShopView; now: number }>;

/** The line under a ticket's name: the desk it waits at, and once it is used what became of it and when. */
function useUnder({ mine, view, now }: Shown) {
  const { t, language } = useI18n();
  const { desk } = view.shop;
  const place =
    mine.status === "delivered" || desk.location === null ? "" : textIn(desk.location, language);
  const at = mine.endedAt === null ? "" : whenText(mine.endedAt, now, desk.timeZone, language);
  return { place, ended: [t(endOf(mine)), at].filter(Boolean).join(" · ") };
}

/** A ticket as it lies on the lane: the prize and its desk, and on the piece that will be torn off how long it waits. */
export function LaneTicket({
  tear,
  stays,
  onPress,
  ...shown
}: Shown &
  Readonly<{
    tear: Tear;
    /** Torn while the player looked, and still in its place. */
    stays?: boolean;
    onPress: () => void;
  }>) {
  const { t, language } = useI18n();
  const { eventId } = useEvent();
  const { mine, now } = shown;
  const small = useSmallPiece(mine, now);
  const { place, ended } = useUnder(shown);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t(mine.status === "delivered" ? "shop.codeTitle" : "market.pass")}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={({ pressed }) => pressed && s.pressed}
    >
      <Ticket
        along="down"
        tear={tear}
        sealed={mine.status === "handed_over"}
        said={joinList([textIn(mine.name, language), ended], language)}
        stays={stays === true}
        kept={(torn) => (
          <TicketFace
            eventId={eventId}
            prize={picturedOf(mine, shown.view)}
            used={torn}
            icon={torn ? undefined : "location-outline"}
            line={torn ? ended : place}
          />
        )}
      >
        <View style={s.small}>
          <Art name={small.art} size={30} />
          <AppText variant="label" numberOfLines={3} style={s.left}>
            {small.words}
          </AppText>
        </View>
      </Ticket>
    </Pressable>
  );
}

const s = StyleSheet.create({
  pressed: { transform: [{ scale: 0.985 }] },
  small: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    padding: 8,
  },
  left: { fontSize: 14, lineHeight: 20, textAlign: "center", color: c.gleam },
});
