import { formatNumber, termFor } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { useSignal } from "#src/api/signal.ts";
import { Art } from "#src/art/Art.tsx";
import { rewardArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Note } from "#src/components/Note.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";
import { CAN_TEXT, saleEndKey, type DeskInfo, type SaleReward } from "#src/operator/desk.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import type { Say } from "#src/operator/use-answer.tsx";
import { useSale, type Sale } from "#src/operator/use-sale.ts";
import type { Visit } from "#src/operator/use-visit.ts";

const pictureOf = ({ kind, name }: SaleReward) =>
  rewardArt({ kind, name: { ar: name.ar ?? "", en: name.en ?? "" } });

/** The offer on the player's phone, with Withdraw while it waits, or how it ended. */
function SaleCard({
  sale,
  player,
  busy,
  onWithdraw,
}: Readonly<{ sale: Sale; player: string; busy: boolean; onWithdraw: () => void }>) {
  const { t, language } = useI18n();
  const lost = useSignal() === "lost";
  const { reward, justBought, outcome, reason } = sale;
  return (
    <Card>
      <View accessibilityLiveRegion="polite" style={s.head}>
        <Art name={pictureOf(reward)} size={64} />
        <View style={s.words}>
          <AppText variant="title" style={s.name}>
            {textIn(reward.name, language)}
          </AppText>
          <AppText>
            {t(outcome === "waiting" ? "operator.desk.saleWaiting" : saleEndKey(outcome, reason), {
              player,
            })}
          </AppText>
        </View>
      </View>
      {justBought && outcome === "waiting" ? (
        <Note alert art="reward-gift" text={t("operator.desk.justBought", { player })} />
      ) : null}
      {outcome === "waiting" ? (
        <Button
          kind="quiet"
          tall={56}
          label={t("operator.desk.withdraw")}
          busy={busy}
          disabled={lost}
          onPress={onWithdraw}
        />
      ) : null}
    </Card>
  );
}

/** What the desk can sell now: a price, and Offer or why not (never the balance). */
function SaleRows({
  rewards,
  busy,
  onOffer,
}: Readonly<{
  rewards: readonly SaleReward[];
  busy: string | null;
  onOffer: (reward: SaleReward) => void;
}>) {
  const { t, language } = useI18n();
  const { terms } = useOperator();
  const lost = useSignal() === "lost";
  return (
    <Rows>
      {rewards.map((reward) => {
        const { id, name, price, can } = reward;
        const cost = t("operator.desk.salePrice", {
          price: formatNumber(price, language),
          currency: termFor(terms.currency, language, price),
        });
        return (
          <Row
            key={id}
            art={pictureOf(reward)}
            title={textIn(name, language)}
            note={can === "ok" ? cost : `${cost} · ${t(CAN_TEXT[can])}`}
            end={
              can === "ok" ? (
                <Button
                  label={t("operator.desk.offer")}
                  accessibilityLabel={`${t("operator.desk.offer")}: ${textIn(name, language)}`}
                  busy={busy === id}
                  disabled={lost || busy !== null}
                  onPress={() => onOffer(reward)}
                />
              ) : undefined
            }
          />
        );
      })}
    </Rows>
  );
}

/** What the player can be offered: nothing to offer, or why not, reads as plainly as the list itself. */
function Offers({ shop }: Readonly<{ shop: Shop }>) {
  const { t } = useI18n();
  const { busy, failed, list, offer, reload, sale } = shop;
  if (list === null)
    return failed ? <Failed onRetry={reload} size="section" /> : <ListSkeleton rows={2} />;
  if (list.kind === "refused") return <Note alert art="padlock" text={t(list.reason)} />;
  if (list.rewards.length === 0)
    return <StateView art="reward-gift" size="section" title={t("operator.desk.nothingToSell")} />;
  // One offer at a time: the player looks at it on their phone now.
  if (sale?.outcome === "waiting") return null;
  return <SaleRows rewards={list.rewards} busy={busy} onOffer={(reward) => void offer(reward)} />;
}

export type Shop = ReturnType<typeof useSale>;

/** The shop for the player at the desk. A sale needs My QR (Q-364 c): someone found by name or phone is not sold to. */
export function useShop({
  visit: { found, source },
  desk,
  say,
}: Readonly<{ visit: Visit; desk: DeskInfo; say: Say }>): Shop {
  const { t, language } = useI18n();
  const code = desk.sells && source.kind === "code" ? source.value : null;
  return useSale(code, say, (reward) =>
    say({
      look: "green",
      word: t("operator.desk.salePaid"),
      player: found.player,
      lines: [textIn(reward.name, language)],
    }),
  );
}

/**
 * "Redeem from the shop" (T-612, FR-1834, ADR-397), while the event's reservation is Off and the shop on. The desk offers
 * one reward; the player pays on their own phone (ADR-137), which takes the price and hands it over in one step.
 */
export function DeskSale({
  visit,
  player,
  shop,
}: Readonly<{ visit: Visit; player: string; shop: Shop }>) {
  const { t } = useI18n();
  const { sale, busy } = shop;
  if (visit.source.kind === "typed")
    return <AppText muted>{t("operator.desk.sellNeedsQr")}</AppText>;
  return (
    <Section title={t("operator.desk.sell")}>
      {sale === null ? null : (
        <SaleCard
          sale={sale}
          player={player}
          busy={busy !== null}
          onWithdraw={() => void shop.withdraw(sale)}
        />
      )}
      <Offers shop={shop} />
    </Section>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 14 },
  words: { flex: 1, gap: 4 },
  name: { fontSize: 19, lineHeight: 28 },
});
