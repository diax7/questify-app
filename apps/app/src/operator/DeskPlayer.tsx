import { termFor } from "@questify/shared";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSignal } from "#src/api/signal.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Note } from "#src/components/Note.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { TextLines } from "#src/components/TextLines.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import {
  actionLabel,
  itemAction,
  pickupMinutesLeft,
  type DeskInfo,
  type DeskItem,
  type ItemAction,
} from "#src/operator/desk.ts";
import { DeskPicture } from "#src/operator/DeskPicture.tsx";
import { DeskSale, useShop, type Shop } from "#src/operator/DeskSale.tsx";
import {
  controlsOf,
  dueNow,
  itemFacts,
  receiptOf,
  stateLines,
  type Done,
} from "#src/operator/item-row.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { Person } from "#src/operator/Person.tsx";
import type { Result } from "#src/operator/ResultCover.tsx";
import { DOUBLE_TAP_MS } from "#src/operator/station-flow.ts";
import { Answered, useAnswer } from "#src/operator/use-answer.tsx";
import { useStepBack } from "#src/operator/use-step-back.ts";
import { useVisit, type Visit } from "#src/operator/use-visit.ts";

type AtDesk = ReturnType<typeof useVisit>;
type Row = Readonly<{
  item: DeskItem;
  desk: DeskInfo;
  at: AtDesk;
  /** The only prize there is: its button stands at the bottom of the page. */
  only: boolean;
  onCancel: () => void;
}>;

/** What can be done with one prize. The only one there is has its hand-over button at the bottom of the page instead. */
function ItemButtons({
  item,
  action,
  at,
  only,
  onCancel,
}: Omit<Row, "desk"> & Readonly<{ action: ItemAction }>) {
  const { t, language } = useI18n();
  const { handOver, cancel } = controlsOf(item, action, at.done[item.id]);
  const off = useSignal() === "lost" || at.busy !== null;
  return (
    <>
      {handOver === null || only ? null : (
        <Button
          tall={56}
          label={t(handOver)}
          busy={at.busy === item.id}
          disabled={off}
          onPress={() => void at.handOver(item)}
        />
      )}
      {cancel ? (
        <Button
          kind="text"
          label={t("operator.desk.cancelYes")}
          accessibilityLabel={`${t("operator.desk.cancelYes")}: ${textIn(item.name, language)}`}
          disabled={off}
          onPress={onCancel}
        />
      ) : null}
    </>
  );
}

/** One waiting prize: what it is, what holds it up, and its buttons (FR-925, FR-509, FR-513). */
function DeskItemCard({ item, desk, at, ...more }: Row) {
  const { t, language } = useI18n();
  const { found } = at;
  const done: Done | undefined = at.done[item.id];
  const action = itemAction(item, desk, found, Date.now());
  const minutes = action === "held" ? pickupMinutesLeft(item, Date.now()) : null;
  const player = isolatedLtr(`@${found.player.username}`);
  const facts = itemFacts(t, language, item);
  const receipt = receiptOf(item, done);
  return (
    <Card>
      <View style={s.head}>
        <DeskPicture item={item} size={64} />
        <View style={s.words}>
          <AppText variant="title" style={s.name}>
            {textIn(item.name, language)}
          </AppText>
          {facts === "" ? null : (
            <AppText muted style={s.facts}>
              {facts}
            </AppText>
          )}
          <TextLines lines={stateLines(t, { action, done, player, minutes })} />
          {receipt === null ? null : (
            <Tag
              label={t(receipt)}
              {...(done === "handed_over" ? ({ tone: "good", icon: "checkmark" } as const) : {})}
            />
          )}
        </View>
      </View>
      <ItemButtons item={item} action={action} at={at} {...more} />
    </Card>
  );
}

/** Asked before a reservation is given up: the player gets the price back (FR-513, F-196). */
function CancelSheet({
  item,
  player,
  close,
  cancel,
}: Readonly<{
  item: DeskItem | null;
  player: string;
  close: () => void;
  cancel: (item: DeskItem) => Promise<void>;
}>) {
  const { t, language } = useI18n();
  const { terms } = useOperator();
  const lost = useSignal() === "lost";
  const [busy, setBusy] = useState(false);
  const sure = async () => {
    if (item === null) return;
    setBusy(true);
    await cancel(item);
    setBusy(false);
    close();
  };
  return (
    <Sheet
      visible={item !== null}
      title={t("operator.desk.cancelTitle")}
      closeLabel={t("operator.desk.keep")}
      onClose={close}
      busy={busy}
      footer={
        <Button
          kind="danger"
          label={t("operator.desk.cancelYes")}
          busy={busy}
          disabled={lost}
          onPress={() => void sure()}
        />
      }
    >
      <AppText variant="label">{item === null ? "" : textIn(item.name, language)}</AppText>
      <AppText>
        {t("operator.desk.cancelBody", {
          player,
          currency: termFor(terms.currency, language, 2),
        })}
      </AppText>
    </Sheet>
  );
}

/** Why nothing can be handed over now, said once for all the prizes. */
function Standing({ at, desk }: Readonly<{ at: AtDesk; desk: DeskInfo }>) {
  const { t } = useI18n();
  const { active, hold, player } = at.found;
  const whom = isolatedLtr(`@${player.username}`);
  if (!active) return <Note alert art="padlock" text={t("operator.desk.inactive")} />;
  if (hold === "paused")
    return <Note alert art="padlock" text={t("operator.desk.paused", { player: whom })} />;
  if (desk.state === "open") return null;
  const shut = desk.state === "closed" ? "shop.deskClosed" : "operator.desk.finished";
  return <Note alert art="gate-closed" text={t(shut)} />;
}

type Onward = Readonly<{ go: () => void; held: boolean; going: boolean }>;

/**
 * On to the next player. `held` while a tap is on its way: nobody would see it refused, with the prize already across the
 * table. An offer to sell that still waits on this player's phone is taken back first; without a connection it runs out
 * by itself, and nobody is kept here.
 */
function useOnward(at: AtDesk, shop: Shop, leave: () => void): Onward {
  const lost = useSignal() === "lost";
  const [going, setGoing] = useState(false);
  const held = at.busy !== null || (shop.busy !== null && !going);
  const go = () => {
    if (held || going) return;
    if (lost || !shop.waits) return leave();
    setGoing(true);
    void shop.clear().then((free) => {
      setGoing(false);
      if (free) leave();
    });
  };
  return { go, held, going };
}

/**
 * Whether a tap at the bottom was meant for what stands there. A button that has just come up, or that means something
 * else by now, stands where another one was a moment ago: under the camera that was the search, and here a prize would go.
 */
function useAimed(what: string): () => boolean {
  const shown = useRef({ what, at: Date.now() });
  if (shown.current.what !== what) shown.current = { what, at: Date.now() };
  return () => Date.now() - shown.current.at >= DOUBLE_TAP_MS;
}

function NextButton({
  onward: { go, going, held },
  main,
  aimed,
}: Readonly<{ onward: Onward; main: boolean; aimed: () => boolean }>) {
  const { t } = useI18n();
  return (
    <Button
      tall={56}
      kind={main ? "primary" : "quiet"}
      label={t("shift.next")}
      busy={going}
      disabled={held}
      onPress={() => (aimed() ? go() : undefined)}
    />
  );
}

/** Under the thumb: the only prize there is, with the way on over it; otherwise the next player. */
function Bottom({
  at,
  desk,
  onward,
  offered,
}: Readonly<{ at: AtDesk; desk: DeskInfo; onward: Onward; offered: boolean }>) {
  const { t } = useI18n();
  const lost = useSignal() === "lost";
  const { found, done, busy } = at;
  const due = dueNow(found, done, desk, Date.now());
  const only = found.items.length === 1 ? due[0] : undefined;
  const aimed = useAimed(only?.id ?? "next");
  const nothing = due.length === 0 && !offered;
  const next = <NextButton onward={onward} main={nothing} aimed={aimed} />;
  if (only === undefined) return next;
  const { handOver } = controlsOf(only, itemAction(only, desk, found, Date.now()), done[only.id]);
  return (
    <>
      {next}
      <Button
        tall={56}
        label={t(actionLabel(only))}
        busy={busy === only.id}
        disabled={lost || busy !== null || handOver === null}
        onPress={() => (aimed() ? void at.handOver(only) : undefined)}
      />
    </>
  );
}

/**
 * The player at the prize desk and what waits for them (FR-925). Nothing here ever pays points (FR-926). While the event
 * sells instead of reserving, the shop stands under it (T-612).
 */
export function DeskPlayer({
  visit,
  desk,
  leave,
}: Readonly<{ visit: Visit; desk: DeskInfo; leave: (last?: Result) => void }>) {
  const { t } = useI18n();
  const { say, over } = useAnswer();
  const at = useVisit({ visit, desk, say, leave });
  const shop = useShop({ visit, desk, say });
  const onward = useOnward(at, shop, leave);
  const { found } = at;
  const player = isolatedLtr(`@${found.player.username}`);
  const [giving, setGiving] = useState<DeskItem | null>(null);
  useStepBack(onward.go);
  return (
    <Answered over={over}>
      <Screen
        title={t("operator.desk")}
        back={onward.go}
        scroll
        pull={at.pull}
        footer={<Bottom at={at} desk={desk} onward={onward} offered={shop.waits} />}
      >
        <Person row player={found.player} />
        <Standing at={at} desk={desk} />
        {found.items.map((item) => (
          <DeskItemCard
            key={item.id}
            item={item}
            desk={desk}
            at={at}
            only={found.items.length === 1}
            onCancel={() => setGiving(item)}
          />
        ))}
        {found.items.length === 0 && !desk.sells ? (
          <StateView art="op-desk" size="section" title={t("crew.noPrize")} />
        ) : null}
        {desk.sells ? <DeskSale visit={visit} player={player} shop={shop} /> : null}
        <CancelSheet
          item={giving}
          player={player}
          close={() => setGiving(null)}
          cancel={at.cancel}
        />
      </Screen>
    </Answered>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 14 },
  words: { flex: 1, gap: 4 },
  name: { fontSize: 19, lineHeight: 28 },
  facts: { fontSize: 14, lineHeight: 21 },
});
