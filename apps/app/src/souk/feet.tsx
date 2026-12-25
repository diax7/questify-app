import { formatNumber } from "@questify/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSignal } from "#src/api/signal.ts";
import { CurrencyIcon } from "#src/components/Amount.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { amountText } from "#src/event/amount.ts";
import { useEvent, useTerms } from "#src/event/EventContext.tsx";
import { isCollecting } from "#src/event/held-prizes.ts";
import { reservationOf } from "#src/event/market.ts";
import { pickupNeedsCheck } from "#src/event/PickupPassClock.ts";
import type { MyRedemption, ShopView } from "#src/event/shop-api.ts";
import type { ShopActions } from "#src/event/use-shop.ts";
import { openWay } from "#src/event/ways.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { beat } from "#src/motion/timing.ts";
import { copyText } from "#src/platform/copy.ts";
import { useDeskPin } from "#src/souk/desk.ts";
import { wayTo, type Prize } from "#src/souk/shelves.ts";

type Doing = Readonly<{ view: ShopView; now: number; actions: ShopActions }>;

/** My QR, which the desk scans to hand a prize over. */
const openMyQr = () => router.push("/my-qr");

/** The button that spends: what it does, and what it costs beside the coin. */
function Reserve({
  prize: { reward },
  quiet,
  read,
  view,
  now,
  actions,
}: Doing &
  Readonly<{
    prize: Prize;
    quiet: boolean;
    /** The terms stand over the button. */
    read: boolean;
  }>) {
  const { t, language } = useI18n();
  const terms = useTerms();
  const lost = useSignal() === "lost";
  const digital = reward.kind === "digital";
  const press = () => {
    // Before a first reservation the terms are read, and the same button stands under them (FR-515).
    if (view.shop.firstRedemption && !read) actions.open({ stage: "offer", reward, terms: true });
    else void actions.reserve(reward, view, now);
  };
  return (
    <Button
      kind={quiet ? "quiet" : "primary"}
      label={t(digital ? "souk.redeem" : "souk.reserve")}
      disabled={lost || actions.pending !== null}
      busy={actions.pending === "reserve"}
      onPress={press}
      after={(look) => (
        <View style={s.price}>
          <CurrencyIcon size={22} />
          <AppText
            variant="label"
            accessibilityLabel={amountText(t, terms, language, reward.price)}
            style={look}
          >
            {formatNumber(reward.price, language)}
          </AppText>
        </View>
      )}
    />
  );
}

/** For a prize that is still too dear: to save for it, and once it is the goal, to earn what is missing. */
function Save({
  prize: { reward },
  view,
  actions,
}: Omit<Doing, "now"> & Readonly<{ prize: Prize }>) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  if (view.goalRewardId === reward.id)
    return (
      <Button
        label={t("souk.earn")}
        onPress={() => {
          actions.close();
          openWay("quests", eventId);
        }}
      />
    );
  return (
    <Button
      label={t("goal.pin")}
      busy={actions.pending === "pin"}
      disabled={actions.pending !== null}
      onPress={() => void actions.pin(reward.id)}
    />
  );
}

/** Without reservations (FR-1834) a prize is bought at the desk: the way there, or the code the desk asks for. */
function ToDesk({ view, close }: Readonly<{ view: ShopView; close: () => void }>) {
  const { t } = useI18n();
  const show = useDeskPin(view.shop.desk);
  return (
    <Button
      label={t(show === undefined ? "heldPrizes.openMyQr" : "market.desk")}
      onPress={() => {
        close();
        (show ?? openMyQr)();
      }}
    />
  );
}

/** What can be done with a prize now: one button, or none when nothing helps. */
export function OfferFoot({
  prize,
  terms,
  ended,
  ...doing
}: Doing & Readonly<{ prize: Prize; terms: boolean; ended: boolean }>) {
  const { t } = useI18n();
  const { view, actions } = doing;
  const { reward, action, mine } = prize;
  const reserve =
    action === "redeem" ? <Reserve {...doing} prize={prize} read={terms} quiet={mine} /> : null;
  const waiting = reservationOf(reward, view);
  switch (wayTo(prize, ended)) {
    case "pass":
      return (
        <>
          {waiting === undefined ? null : (
            <Button
              label={t("market.pass")}
              onPress={() => actions.open({ stage: "ticket", id: waiting.id, out: "shown" })}
            />
          )}
          {reserve}
        </>
      );
    case "desk":
      return <ToDesk view={view} close={actions.close} />;
    case "save":
      return <Save {...doing} prize={prize} />;
    default:
      return reserve;
  }
}

function Copy({ code }: Readonly<{ code: string }>) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), beat.fall);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      label={t(copied ? "souk.copied" : "souk.copyCode")}
      onPress={() => void copyText(code).then(setCopied)}
    />
  );
}

/** What brings a ticket on: to the desk's handover, to its code, or to what became of it. */
export function PassFoot({
  mine,
  view,
  now,
  actions,
  again,
}: Doing & Readonly<{ mine: MyRedemption; again: () => Promise<void> }>) {
  const { t } = useI18n();
  const { pending, close, collect } = actions;
  const { desk } = view.shop;
  if (mine.status === "delivered") return mine.code === null ? null : <Copy code={mine.code} />;
  if (pickupNeedsCheck(mine, now))
    return <Button kind="quiet" label={t("market.expiring")} onPress={() => void again()} />;
  if (desk.confirm === "desk_offer" || isCollecting(mine, now))
    return (
      <Button
        label={t("heldPrizes.openMyQr")}
        disabled={pending !== null}
        onPress={() => {
          close();
          openMyQr();
        }}
      />
    );
  return (
    <Button
      label={t("shop.collect")}
      busy={pending === "collect"}
      disabled={pending !== null || desk.state !== "open"}
      onPress={() => void collect(mine)}
    />
  );
}

const s = StyleSheet.create({
  price: { flexDirection: "row", alignItems: "center", gap: 5 },
});
