import type { MemberMaps } from "@questify/shared";
import { formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { IDEA_ART, TAB_ART } from "#src/art/meaning.ts";
import { Section } from "#src/components/Card.tsx";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useWordScale } from "#src/components/TextRoom.tsx";
import { Coming, useLast } from "#src/event/Coming.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { isCollecting, type HeldPrizes } from "#src/event/held-prizes.ts";
import type { Home } from "#src/event/home-api.ts";
import { useLive } from "#src/event/LiveContext.tsx";
import { venuePlaces } from "#src/event/maps.ts";
import { usePickupClock } from "#src/event/PickupPassClock.ts";
import { prizeArt } from "#src/event/prize-art.ts";
import { Fact } from "#src/event/QuestFacts.tsx";
import { startCollect } from "#src/event/shop-api.ts";
import { shopLine } from "#src/event/shop-window.ts";
import { deskTime, prizesWaiting, timeLeft, type WaitingPrize } from "#src/event/waiting.ts";
import { openWay } from "#src/event/ways.ts";
import { whenText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

type Desk = HeldPrizes["desk"];
type Clock = Readonly<{ now: number; zone: string }>;

/** My QR, which the desk scans to hand a prize over. */
const openPass = () => router.push("/my-qr");

/** Starts the handover of one prize, which My QR then shows to the desk (T-602d). */
function useCollect(refresh: () => void) {
  const { t, language } = useI18n();
  const [pending, setPending] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const collect = async (id: string) => {
    setPending(id);
    setProblem(null);
    const answer = await startCollect(api.session, id);
    setPending(null);
    if (answer.kind === "signed_out") router.replace("/home");
    else if (answer.kind === "done") {
      openPass();
      refresh();
    } else
      setProblem(
        answer.kind === "refused" && answer.problem !== null
          ? answer.problem[language]
          : t("join.network"),
      );
  };
  return { pending, problem, collect };
}

function TimeTag({ prize, now, zone }: Clock & Readonly<{ prize: WaitingPrize }>) {
  const { t, language } = useI18n();
  if (isCollecting(prize, now))
    return <Tag tone="good" icon="checkmark" label={t("shop.collecting")} />;
  const left = timeLeft(prize, now);
  if (left === null || prize.reservedUntil === null) return null;
  if (left.kind === "minutes")
    return (
      <Tag
        tone="hot"
        icon="hourglass-outline"
        label={t("town.minutes", { minutes: formatNumber(left.minutes, language) })}
      />
    );
  const time = whenText(prize.reservedUntil, now, zone, language);
  return <Tag icon="hourglass-outline" label={t("town.until", { time })} />;
}

/** A prize with its picture, the place it was won with, and how long it waits. `button` collects it here. */
function PrizeRow({
  prize,
  button,
  onPress,
  ...clock
}: Clock &
  Readonly<{
    prize: WaitingPrize;
    button: Readonly<{ busy: boolean; disabled: boolean; onPress: () => void }> | null;
    onPress: () => void;
  }>) {
  const { t, language } = useI18n();
  const { width } = useWindowDimensions();
  const scale = useWordScale();
  // Beside a button the narrowest phones, and large words, leave a name no room; there it stands under the words.
  const beside = width >= 360 && scale <= 1.2;
  const name = textIn(prize.name, language);
  const collect =
    button === null ? null : (
      <View style={beside ? s.button : s.under}>
        <Button
          label={t("shop.collect")}
          accessibilityLabel={t("market.offer", { name, action: t("shop.collect") })}
          {...button}
        />
      </View>
    );
  return (
    <Row
      art={prizeArt(prize.name)}
      title={name}
      note={
        prize.rank === null
          ? undefined
          : t("town.rank", { rank: formatNumber(prize.rank, language) })
      }
      facts={
        <View style={s.facts}>
          <TimeTag prize={prize} {...clock} />
          {beside ? null : collect}
        </View>
      }
      end={beside ? collect : undefined}
      onPress={button === null ? onPress : undefined}
    />
  );
}

/** Where the prizes are handed over, and until when; a tap shows it on the event's map. */
function DeskRow({
  desk,
  maps,
  eventId,
  now,
  zone,
}: Clock & Readonly<{ desk: Desk; maps: MemberMaps | null; eventId: string }>) {
  const { t, language } = useI18n();
  const place = desk.location === null ? "" : textIn(desk.location, language);
  const spot = venuePlaces(maps ?? undefined, language).get(place.trim().toLowerCase()) ?? null;
  const time = deskTime(desk, now);
  const at = "at" in time ? whenText(time.at, now, zone, language) : "";
  const says = {
    open: null,
    until: ["hourglass-outline", t("town.openUntil", { time: at })],
    opens: ["hourglass-outline", t("town.deskOpens", { time: at })],
    closed: ["lock-closed-outline", t("town.closed")],
  } as const;
  const said = says[time.kind];
  return (
    <Row
      art={IDEA_ART.prizeDesk}
      title={t("town.desk")}
      facts={
        <View style={s.facts}>
          {place === "" ? null : <Fact icon="location-outline" words={place} whole />}
          {said === null ? null : <Fact icon={said[0]} words={said[1]} whole />}
        </View>
      }
      onPress={
        spot === null
          ? undefined
          : () =>
              router.push({
                pathname: "/event/[eventId]/maps",
                params: { eventId, map: spot.map, pin: spot.pin },
              })
      }
    />
  );
}

/** The event team answered a question of theirs, and they have not read it yet (T-310). */
export function AnsweredRow({ eventId }: Readonly<{ eventId: string }>) {
  const { t } = useI18n();
  return (
    <Row
      art={IDEA_ART.help}
      title={t("home.helpAnswered")}
      onPress={() => router.push(`/event/${eventId}/help`)}
    />
  );
}

/** After the event the shop stays open for a while: the last call to spend what was earned (ADR-338). */
function ShopRow({ home, now }: Readonly<{ home: Home; now: number }>) {
  const { t, language } = useI18n();
  const closesAt = home.shopWindow?.closesAt ?? null;
  if (closesAt === null) return null;
  const time = whenText(closesAt, now, home.event.timezone, language);
  return (
    <Row
      art={TAB_ART.rewards}
      title={t("town.shop")}
      facts={
        <View style={s.facts}>
          <Tag tone="hot" icon="hourglass-outline" label={t("town.openUntil", { time })} />
        </View>
      }
      onPress={() => openWay("rewards", home.event.id)}
    />
  );
}

/** What waits for this player now, or nothing. */
function useWaiting(home: Home, held: HeldPrizes | null, ended: boolean, refresh: () => void) {
  const { clockOffsetMs } = useLive();
  const prizes = prizesWaiting(held, home.win, Date.now() + clockOffsetMs);
  const now = usePickupClock(prizes, refresh);
  const lastCall = shopLine(home.shopWindow, ended, now)?.kind === "open";
  const answered = home.helpUnread > 0;
  const there = prizes.length > 0 || answered || lastCall;
  return { now, there, shown: useLast({ prizes, answered, lastCall, held }, there) };
}

/** The prizes to collect, the desk they wait at, and what starts the handover there. */
function Prizes({
  prizes,
  desk,
  maps,
  eventId,
  refresh,
  ...clock
}: Clock &
  Readonly<{
    prizes: readonly WaitingPrize[];
    desk: Desk | null;
    maps: MemberMaps | null;
    eventId: string;
    refresh: () => void;
  }>) {
  const { t } = useI18n();
  const { featureOn } = useEvent();
  const { pending, problem, collect } = useCollect(refresh);
  const collects = desk?.confirm === "collect_first" && desk.state === "open";
  // A prize that cannot be collected at this moment still leads to its place: the shop's list, or the pass at the desk.
  const see = () => (featureOn("shop") ? openWay("rewards", eventId) : openPass());
  const buttonOf = ({ id }: WaitingPrize) => ({
    busy: pending === id,
    disabled: pending !== null,
    onPress: () => void collect(id),
  });
  return (
    <>
      <Rows>
        {prizes.map((prize) => (
          <PrizeRow
            key={prize.id}
            prize={prize}
            {...clock}
            onPress={see}
            button={collects ? buttonOf(prize) : null}
          />
        ))}
        {desk === null ? null : <DeskRow desk={desk} maps={maps} eventId={eventId} {...clock} />}
      </Rows>
      {desk?.confirm === "desk_offer" ? (
        <Button label={t("heldPrizes.openMyQr")} onPress={openPass} />
      ) : null}
      {problem === null ? null : <Alarm text={problem} />}
    </>
  );
}

/**
 * What waits for this player: the prizes they won or reserved and where to collect them (T-602d, FR-1718), an answer of the
 * event team they have not read (T-310), and after the event the shop's last call. It is gone once nothing waits.
 */
export function WaitingForYou({
  home,
  held,
  maps,
  ended,
  refresh,
}: Readonly<{
  home: Home;
  held: HeldPrizes | null;
  maps: MemberMaps | null;
  ended: boolean;
  refresh: () => void;
}>) {
  const { t } = useI18n();
  const { now, there, shown } = useWaiting(home, held, ended, refresh);
  const { id: eventId, timezone: zone } = home.event;
  return (
    <Coming open={there}>
      <Section title={t("town.waiting")}>
        {shown.prizes.length === 0 ? null : (
          <Prizes
            prizes={shown.prizes}
            desk={shown.held?.desk ?? null}
            maps={maps}
            eventId={eventId}
            refresh={refresh}
            now={now}
            zone={zone}
          />
        )}
        <Rows>
          {shown.answered ? <AnsweredRow eventId={eventId} /> : null}
          {shown.lastCall ? <ShopRow home={home} now={now} /> : null}
        </Rows>
      </Section>
    </Coming>
  );
}

const s = StyleSheet.create({
  facts: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 3 },
  button: { flexShrink: 0 },
  under: { width: "100%" },
});
