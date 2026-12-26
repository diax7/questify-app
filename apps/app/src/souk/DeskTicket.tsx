import { EXPEDITION as c, formatNumber, joinList } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import { CURRENCY_ART, IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { amountText } from "#src/event/amount.ts";
import { leftText } from "#src/event/countdown.ts";
import { heldUntil } from "#src/event/PickupPassClock.ts";
import { countdown, type DeskSaleNow, type ShopView } from "#src/event/shop-api.ts";
import { useClock } from "#src/event/use-clock.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { useAloud } from "#src/souk/aloud.ts";
import type { DeskTicket as Shown, Held } from "#src/souk/desk-tickets.ts";
import { picturedAtDesk } from "#src/souk/pictured.ts";
import { Ticket } from "#src/souk/Ticket.tsx";
import { TicketFace } from "#src/souk/TicketFace.tsx";
import type { DeskTickets } from "#src/souk/use-desk-tickets.ts";
import { endOf } from "#src/souk/use-ticket-words.ts";

/** Until when it is held, on which clock, and whether that still counts. */
type Runs = Readonly<{ until: string | null; aheadMs: number; ticks: boolean }>;

/** How long it is still held, by the second. */
const useLeft = ({ until, aheadMs, ticks }: Runs): string =>
  countdown(until, useClock(ticks ? "second" : "minute") + aheadMs);

/** How long the prize itself waits, as its ticket among the rewards says it; null while its shop is not known. */
function useWaits({ item }: Held, shop: ShopView | null | undefined, aheadMs: number) {
  const { language } = useI18n();
  const now = useClock() + aheadMs;
  const mine = shop?.redemptions.find(({ id }) => id === item.id);
  const until = mine === undefined ? null : heldUntil(mine);
  return until === null ? null : leftText(Date.parse(until) - now, language);
}

/** The prize lies ready at the desk (collect first). The desk's few minutes stand with the code that is held out. */
function Ready({ waits }: Readonly<{ waits: string | null }>) {
  const { t } = useI18n();
  return (
    <View style={s.ready}>
      <Art name={IDEA_ART.prizeDesk} size={44} />
      <View style={s.fill}>
        <AppText variant="label" style={s.words}>
          {t("shop.collecting")}
        </AppText>
        {waits === null ? null : <AppText muted>{t("souk.timeLeft", { time: waits })}</AppText>}
      </View>
    </View>
  );
}

/** Something the desk asks, which is only the player's to answer (ADR-137). */
function Asks({ question, children }: Readonly<{ question: string; children: ReactNode }>) {
  useAloud(question);
  return (
    <View accessible accessibilityRole="alert" accessibilityLabel={question} style={s.asked}>
      {children}
    </View>
  );
}

/** What the desk sells: its price, what is left after it, and the terms before a first purchase (FR-1834). */
function Sale({ sale, ...runs }: Readonly<{ sale: DeskSaleNow }> & Omit<Runs, "until">) {
  const { t, language } = useI18n();
  const left = useLeft({ until: sale.until, ...runs });
  const price = amountText(t, sale, language, sale.price);
  const rules = sale.rules === null ? "" : textIn(sale.rules, language);
  return (
    <>
      <Asks question={t("myQr.saleTitle", { name: textIn(sale.name, language), price })}>
        <Art name={CURRENCY_ART[sale.currency.icon]} size={30} />
        <AppText variant="title" style={s.price}>
          {price}
        </AppText>
      </Asks>
      {sale.justBought ? <Alarm text={t("myQr.justBought")} /> : null}
      <AppText>
        {t("myQr.saleBalance", { balance: formatNumber(sale.balanceAfter, language) })}
      </AppText>
      {rules === "" ? null : (
        <View>
          <AppText variant="label">{t("myQr.saleRules")}</AppText>
          <AppText own muted>
            {rules}
          </AppText>
        </View>
      )}
      <AppText muted>{t("myQr.saleLeft", { time: left })}</AppText>
    </>
  );
}

type Answering = Readonly<{ ticket: Shown }> & Pick<DeskTickets, "pressed" | "answer">;

/**
 * The player's two answers. The one that takes it glows, like everything on the lane that can be had now, and still does
 * on the piece that falls off once it was taken.
 */
function Answers({ ticket, pressed, answer }: Answering) {
  const { t } = useI18n();
  const mine = pressed?.id === ticket.item.id ? pressed : null;
  const shut = ticket.state === "left" || pressed !== null;
  return (
    <>
      <View style={!shut && s.glows}>
        <Button
          label={t(ticket.from === "sale" ? "myQr.pay" : "myQr.accept")}
          busy={mine?.takes === true}
          disabled={shut}
          onPress={() => void answer(ticket, true)}
        />
      </View>
      <Button
        kind="text"
        label={t("operator.notNow")}
        busy={mine?.takes === false}
        disabled={shut}
        onPress={() => void answer(ticket, false)}
      />
    </>
  );
}

/** What the desk holds out: a prize that is the player's already, or one it sells them. */
function Offered({ aheadMs, ...asked }: Answering & Pick<Runs, "aheadMs">) {
  const { t, language } = useI18n();
  const { from, item, state } = asked.ticket;
  const question = t("myQr.offerTitle", { name: textIn(item.name, language) });
  return (
    <View style={s.offered}>
      {from === "sale" ? (
        <Sale sale={item} aheadMs={aheadMs} ticks={state === "here"} />
      ) : (
        <Asks question={question}>
          <AppText variant="label" style={s.words}>
            {question}
          </AppText>
        </Asks>
      )}
      <Answers {...asked} />
    </View>
  );
}

/** Where the desk stands, for what still waits there. */
function usePlace({ from, item }: Held, shop: ShopView | null | undefined): string {
  const { language } = useI18n();
  const place = from === "sale" ? item.desk : (shop?.shop.desk.location ?? null);
  return place === null ? "" : textIn(place, language);
}

/**
 * What the desk holds for the player, as the ticket it is (section 3.5). It is torn at the moment the prize changes hands,
 * and stays where it is after that, so nothing on the page moves.
 */
export function DeskTicket({
  ticket,
  shop,
  aheadMs,
  pressed,
  answer,
}: Readonly<{
  ticket: Shown;
  /** Its event's shop: undefined while that is asked, and null when it could not be read. */
  shop: ShopView | null | undefined;
  /** How far the server's clock is ahead of the phone's. */
  aheadMs: number;
}> &
  Pick<DeskTickets, "pressed" | "answer">) {
  const { t, language } = useI18n();
  const { from, item, state } = ticket;
  const taken = state === "taken";
  const place = usePlace(ticket, shop);
  const waits = useWaits(ticket, shop, aheadMs);
  const end = t(endOf({ status: "handed_over", kind: item.kind }));
  return (
    <Ticket
      along="across"
      tear={taken ? "tears" : "whole"}
      sealed={taken}
      said={joinList([textIn(item.name, language), end], language)}
      kept={(used) => (
        <TicketFace
          eventId={item.eventId ?? ""}
          prize={picturedAtDesk(ticket, shop)}
          used={used}
          icon={used ? undefined : "location-outline"}
          line={used ? end : place}
        />
      )}
    >
      {from === "pass" && item.state === "collecting" ? (
        <Ready waits={waits} />
      ) : (
        <Offered ticket={ticket} aheadMs={aheadMs} pressed={pressed} answer={answer} />
      )}
    </Ticket>
  );
}

const s = StyleSheet.create({
  ready: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  offered: { gap: 10, padding: 16, paddingBottom: 8 },
  glows: { borderRadius: 18, boxShadow: "0 0 16px #F6C25B8C" },
  asked: { flexDirection: "row", alignItems: "center", gap: 8 },
  fill: { flex: 1 },
  words: { fontSize: 16, lineHeight: 24 },
  price: { flex: 1, fontSize: 23, lineHeight: 33, color: c.gleam },
});
