import { EXPEDITION as c, joinList } from "@questify/shared";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { useSmallPhone } from "#src/components/small-phone.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import type { MyRedemption, ShopView } from "#src/event/shop-api.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { sounds } from "#src/platform/sound.ts";
import { picturedOf } from "#src/souk/pictured.ts";
import type { Tear } from "#src/souk/tear.ts";
import { Ticket } from "#src/souk/Ticket.tsx";
import { TicketFace } from "#src/souk/TicketFace.tsx";
import { endOf, useEnd, useSmallPiece } from "#src/souk/use-ticket-words.ts";

type Shown = Readonly<{ mine: MyRedemption; view: ShopView; now: number }>;

/** The desk a ticket waits at, under its name. A small phone leaves it to the ticket itself. */
function usePlace({ mine, view }: Omit<Shown, "now">): string {
  const { language } = useI18n();
  const small = useSmallPhone();
  const { location } = view.shop.desk;
  return small || mine.status === "delivered" || location === null
    ? ""
    : textIn(location, language);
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
  const place = usePlace(shown);
  const ended = useEnd(mine, shown.view);
  const sealed = mine.status === "handed_over";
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
        sealed={sealed}
        said={joinList([textIn(mine.name, language), ended], language)}
        stays={stays === true}
        kept={(torn) => (
          <TicketFace
            eventId={eventId}
            prize={picturedOf(mine, shown.view)}
            used={torn}
            sealed={torn && sealed}
            icon={torn ? undefined : "location-outline"}
            // Torn just now: its date is only news on a used one.
            line={torn ? (stays === true ? t(endOf(mine)) : ended) : place}
          />
        )}
      >
        <View style={s.small}>
          <Art name={small.art} size={30} />
          <AppText variant="label" numberOfLines={3} maxFontSizeMultiplier={MOST} style={s.left}>
            {small.words}
          </AppText>
        </View>
      </Ticket>
    </Pressable>
  );
}

/** How large its words may get on the small piece, so that "minutes" stays one word. The open ticket says them at any size. */
const MOST = 1.2;

const s = StyleSheet.create({
  pressed: { transform: [{ scale: 0.985 }] },
  small: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 8,
  },
  left: { fontSize: 14, lineHeight: 20, textAlign: "center", color: c.gleam },
});
