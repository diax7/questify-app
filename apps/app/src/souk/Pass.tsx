import { EXPEDITION as c, formatNumber, joinList, type MessageKey } from "@questify/shared";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { PopIn } from "#src/components/motion.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { useSmallPhone } from "#src/components/small-phone.ts";
import { Tag } from "#src/components/Tag.tsx";
import { leftText } from "#src/event/countdown.ts";
import { useEvent } from "#src/event/EventContext.tsx";
import { heldUntil, pickupNeedsCheck } from "#src/event/PickupPassClock.ts";
import type { MyRedemption, ShopView } from "#src/event/shop-api.ts";
import { dateText, whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { DeskLines, Line } from "#src/souk/Line.tsx";
import { useShowcase } from "#src/souk/Offer.tsx";
import { picturedOf } from "#src/souk/pictured.ts";
import { PrizePicture } from "#src/souk/PrizePicture.tsx";
import type { Tear } from "#src/souk/tear.ts";
import { SEAL_ROOM, Ticket } from "#src/souk/Ticket.tsx";
import { endOf, useSmallPiece } from "#src/souk/use-ticket-words.ts";
import { useTurn } from "#src/souk/use-turn.ts";

type Shown = Readonly<{ mine: MyRedemption; view: ShopView; now: number }>;

/** The air around the picture on a ticket. */
const MARGIN = 13;
/** The least room the words beside it need. */
const WORDS = 132;

/** Where a prize that was not bought comes from: a place in the ranking, or a quest. */
function useSource({ rank, source }: MyRedemption): string | null {
  const { t, language } = useI18n();
  if (rank !== null) return t("win.rankPrize", { rank: formatNumber(rank, language) });
  return source === "quest" ? t("win.questReward") : null;
}

/** What the ticket is to the player now. A code that cannot be shown has no mark. */
function markOf({ status, code }: MyRedemption): MessageKey | null {
  if (status !== "delivered") return "market.reserved";
  return code === null ? null : "shop.codeTitle";
}

/**
 * That it is the player's now. It pops in when a ticket that was just made lies there; on one that is only opened it is no
 * news. It is read with the name of the prize (`Name`).
 */
function Mark({ label, landed }: Readonly<{ label: string; landed: boolean }>) {
  const [news] = useState(!landed);
  const comes = news && landed;
  const mark = <Tag tone="good" icon="checkmark" label={label} />;
  return (
    <View aria-hidden={!landed || news} style={[s.mark, !landed && s.hidden]}>
      {comes ? <PopIn>{mark}</PopIn> : mark}
    </View>
  );
}

const ENDS: Readonly<Partial<Record<string, LineIcon>>> = {
  handed_over: "checkmark-circle-outline",
  cancelled: "arrow-undo-outline",
};

/** What was paid for a ticket comes back when it ran out or was given back (FR-508). An award was never paid for. */
const cameBack = ({ source, status }: MyRedemption): boolean =>
  source === "shop" && (status === "cancelled" || status === "expired");

/** What became of a ticket that no longer waits, what came back for it, and when. The date stands clear of the seal. */
function Ended({ mine, view }: Omit<Shown, "now">) {
  const { t, language } = useI18n();
  const { endedAt, status, price } = mine;
  const amount = formatNumber(price, language);
  return (
    <View>
      <Line icon={ENDS[status] ?? "hourglass-outline"} words={t(endOf(mine))} />
      {cameBack(mine) ? (
        <Line icon="wallet-outline" words={t("souk.returned", { amount })} />
      ) : null}
      {endedAt === null ? null : (
        <View style={status === "handed_over" && s.clear}>
          <Line
            fine
            icon="calendar-outline"
            words={dateText(endedAt, view.shop.desk.timeZone, language)}
          />
        </View>
      )}
    </View>
  );
}

type Face = Shown & Readonly<{ used: boolean; landed: boolean; turned: boolean }>;

/** What the prize is called. A ticket that was just made says here what it is, too: its mark is read with the name. */
function Name({ used, landed, turned, mine }: Omit<Face, "view" | "now">) {
  const { t, language } = useI18n();
  const [news] = useState(!landed);
  const head = useTurn(turned && !used, landed);
  const name = textIn(mine.name, language);
  const mark = news ? markOf(mine) : null;
  return (
    <View
      ref={head}
      accessible
      accessibilityRole="header"
      aria-level={2}
      accessibilityLabel={mark === null ? name : `${t(mark)}. ${name}`}
      tabIndex={-1}
    >
      <AppText variant="title" style={s.name}>
        {name}
      </AppText>
    </View>
  );
}

/** The desk a ticket waits at, or what became of it. A code waits nowhere. */
function After({ used, mine, view, now }: Omit<Face, "landed" | "turned">) {
  if (used) return <Ended mine={mine} view={view} />;
  return mine.status === "delivered" ? null : <DeskLines desk={view.shop.desk} now={now} />;
}

/** The prize itself: whole, in a square, with its name beside it, or under it where the words are too large for that. */
function Subject({ children, ...face }: Omit<Face, "now"> & { children: ReactNode }) {
  const { used, landed, mine, view } = face;
  const { t } = useI18n();
  const { eventId } = useEvent();
  const { fontScale } = useWindowDimensions();
  const small = useSmallPhone();
  const { wide } = useShowcase();
  const source = useSource(mine);
  const mark = used ? null : markOf(mine);
  const side = small ? 96 : wide ? 160 : 144;
  return (
    <View style={s.subject}>
      <View style={[s.photo, used && s.old]}>
        <PrizePicture eventId={eventId} prize={picturedOf(mine, view)} width={side} height={side} />
      </View>
      <View style={[s.words, { flexBasis: WORDS * fontScale }]}>
        {mark === null ? null : <Mark label={t(mark)} landed={landed} />}
        <Name {...face} />
        {source === null ? null : <AppText muted>{source}</AppText>}
        {children}
      </View>
    </View>
  );
}

/** The piece the player keeps: the prize, and under it, or beside it on a wide page, what there is to know. */
function Kept({ now, ...face }: Face) {
  const { wide } = useShowcase();
  const after = <After {...face} now={now} />;
  return (
    <View style={s.kept}>
      <Subject {...face}>{wide ? after : null}</Subject>
      {wide ? null : <View style={s.after}>{after}</View>}
    </View>
  );
}

/** The code of a digital prize. It can be selected, and reads from left to right in Arabic as well. */
function Code({ code, testCode }: Pick<MyRedemption, "code" | "testCode">) {
  const { t } = useI18n();
  return (
    <View style={s.small}>
      {code === null ? (
        <AppText>{t("shop.codeUnavailable")}</AppText>
      ) : (
        <View style={s.plate}>
          <AppText variant="title" selectable adjustsFontSizeToFit numberOfLines={1} style={s.code}>
            {code}
          </AppText>
        </View>
      )}
      {testCode ? <AppText muted>{t("rehearsal.testCode")}</AppText> : null}
    </View>
  );
}

/** How long the prize waits, large enough to be read at arm's length. */
function Left({ mine, view, now }: Shown) {
  const { t, language } = useI18n();
  const { art, words } = useSmallPiece(mine, now);
  // The prize's own time, also while the desk has it ready: those few minutes stand with the code on My QR.
  const until = heldUntil(mine);
  const span = until === null ? null : leftText(Date.parse(until) - now, language);
  const waits = until !== null && !pickupNeedsCheck(mine, now);
  return (
    <View style={[s.small, s.beside]}>
      <Art name={art} size={48} />
      <View style={s.fill}>
        <AppText variant="label" style={s.time}>
          {waits && span !== null && words === span ? t("souk.timeLeft", { time: span }) : words}
        </AppText>
        {waits ? (
          <AppText muted>
            {t("town.until", { time: whenText(until, now, view.shop.desk.timeZone, language) })}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

/** An award is not the player's to cancel, and after its time only the server knows what became of a reservation. */
const canGoBack = (mine: MyRedemption, now: number): boolean =>
  mine.status === "reserved" && mine.source === "shop" && !pickupNeedsCheck(mine, now);

/**
 * What a player may still want of a ticket: to say that something is wrong with it, and last, in quiet ink, to give it
 * back. From the help page Back leads to this ticket again.
 */
function Quietly({
  mine,
  now,
  onCancel,
}: Omit<Shown, "view"> & Readonly<{ onCancel: (() => void) | undefined }>) {
  const { t } = useI18n();
  const { eventId, helpOn } = useEvent();
  return (
    <View style={s.quietly}>
      {helpOn ? (
        <Button
          kind="text"
          label={t("help.prizeProblem")}
          onPress={() =>
            router.push({ pathname: "/event/[eventId]/help", params: { eventId, kind: "prize" } })
          }
        />
      ) : null}
      {canGoBack(mine, now) ? (
        <Button
          kind="text"
          muted
          label={t("shop.cancel")}
          disabled={onCancel === undefined}
          onPress={() => onCancel?.()}
        />
      ) : null}
    </View>
  );
}

/** The ticket of a prize (section 3.5): it waits at the desk, holds a code, or was used. */
export function Pass({
  mine,
  view,
  now,
  tear,
  landed,
  turned,
  onCancel,
}: Shown &
  Readonly<{
    tear: Tear;
    /** It lies there. While it still comes out of the slot, it does not say yet that it is reserved. */
    landed: boolean;
    /** It took the place of the prize on the sheet. */
    turned: boolean;
    /** Undefined while a call runs. */
    onCancel: (() => void) | undefined;
  }>) {
  const { t, language } = useI18n();
  const shown = { mine, view, now };
  return (
    <View style={s.pass}>
      <Ticket
        along="across"
        tear={tear}
        sealed={mine.status === "handed_over"}
        said={joinList([textIn(mine.name, language), t(endOf(mine))], language)}
        kept={(used) => <Kept {...shown} used={used} landed={landed} turned={turned} />}
      >
        {mine.status === "delivered" ? <Code {...mine} /> : <Left {...shown} />}
      </Ticket>
      <Quietly mine={mine} now={now} onCancel={onCancel} />
    </View>
  );
}

const s = StyleSheet.create({
  pass: { gap: 12 },
  kept: { padding: MARGIN, paddingBottom: 16, gap: 10 },
  subject: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14 },
  photo: { overflow: "hidden", borderRadius: 12, borderWidth: 1, borderColor: "#E8BC7080" },
  old: { opacity: 0.75, borderColor: c.rule },
  words: { flexGrow: 1, flexShrink: 1, gap: 6 },
  after: { gap: 4, paddingHorizontal: 4 },
  clear: { marginEnd: SEAL_ROOM - MARGIN },
  mark: { alignSelf: "flex-start" },
  hidden: { opacity: 0 },
  name: { fontSize: 23, lineHeight: 32 },
  small: { gap: 8, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 },
  beside: { flexDirection: "row", alignItems: "center", gap: 14 },
  fill: { flex: 1 },
  time: { fontSize: 19, lineHeight: 28, color: c.gleam },
  plate: {
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: c.cream,
  },
  code: {
    writingDirection: "ltr",
    color: c.pine,
    fontSize: 25,
    lineHeight: 35,
    letterSpacing: 1.5,
  },
  quietly: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: 10,
  },
});
