import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { Button, Problem } from "#src/components/Controls.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import type { DeskTicket as Shown } from "#src/souk/desk-tickets.ts";
import { DeskTicket } from "#src/souk/DeskTicket.tsx";
import { useDeskTickets } from "#src/souk/use-desk-tickets.ts";

/**
 * A ticket that asks for an answer or is torn comes into view: by then the desk has read the code above it. One that only
 * lies ready leaves the code where it is.
 */
const calls = ({ from, item, state }: Shown): boolean =>
  state === "taken" || from === "sale" || item.state === "offered";

/**
 * Under My QR (T-206, T-612): the prizes the desk has ready for the player or holds out to them, and what it sells, each
 * as its ticket. The page's own code stays above them.
 */
export function DeskItems() {
  const { t } = useI18n();
  const { tickets, shops, aheadMs, pressed, problem, answer, again, stopped } = useDeskTickets();
  const bring = useBring();
  const top = useRef<View>(null);
  const calling = tickets.some(calls);
  useEffect(() => {
    if (calling) bring(top.current);
  }, [calling, bring]);
  return (
    <View ref={top} collapsable={false} style={s.all}>
      <Problem problem={problem} />
      {tickets.map((ticket) => (
        <Enter key={ticket.item.id}>
          <DeskTicket
            ticket={ticket}
            shop={shops[ticket.item.eventId ?? ""]}
            aheadMs={aheadMs}
            pressed={pressed}
            answer={answer}
          />
        </Enter>
      ))}
      {stopped ? (
        <Button kind="quiet" label={t("myQr.checkAgain")} onPress={() => void again()} />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({ all: { alignSelf: "stretch", gap: 14 } });
