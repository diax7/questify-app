import { formatNumber, joinList, type MessageKey } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useSignal } from "#src/api/signal.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { Tag, type TagTone } from "#src/components/Tag.tsx";
import { isolatedName } from "#src/event/full-name.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { ageWords } from "#src/operator/age.ts";
import type { WaitingPrize } from "#src/operator/desk-list.ts";
import { DeskPicture } from "#src/operator/DeskPicture.tsx";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import type { useDeskList } from "#src/operator/use-desk-list.ts";

/** What is special about one of them: it cannot be handed over now, or its player stands at the desk. */
function stateOf({
  active,
  hold,
  ready,
}: WaitingPrize): Readonly<{ word: MessageKey; tone: TagTone }> | null {
  if (!active || hold !== null) return { word: "crew.onHold", tone: "bad" };
  return ready ? { word: "shop.collecting", tone: "good" } : null;
}

/** One prize that waits: what it is, whose, and since when. It opens that player at the desk. */
function PrizeRow({ prize }: Readonly<{ prize: WaitingPrize }>) {
  const { t, language } = useI18n();
  const { eventId } = useOperator();
  const lost = useSignal() === "lost";
  const { name, player, reservedAt } = prize;
  const title = textIn(name, language);
  const names = [isolatedLtr(`@${player.username}`)];
  if (player.fullName !== null) names.push(isolatedName(player.fullName));
  const state = stateOf(prize);
  const word = state === null ? "" : t(state.word);
  const waits = ageWords(reservedAt, t, language);
  const spoken = [title, ...names, word, waits].filter((text) => text !== "");
  const open = () =>
    router.navigate(`/operator/${eventId}/desk-scan?player=${encodeURIComponent(player.username)}`);
  return (
    <Row
      lead={<DeskPicture item={prize} size={44} />}
      title={title}
      note={names.join(" · ")}
      label={joinList(spoken, language)}
      facts={
        state === null ? null : (
          <View style={s.tags}>
            <Tag tone={state.tone} label={word} />
          </View>
        )
      }
      end={
        <AppText variant="label" muted style={s.age}>
          {waits}
        </AppText>
      }
      onPress={lost ? undefined : open}
    />
  );
}

/** Everything that waits at this desk (FR-925): how many, and each of them. */
export function WaitingPrizes({ list }: Readonly<{ list: ReturnType<typeof useDeskList> }>) {
  const { t, language } = useI18n();
  // Without an answer there is nothing to say: a player can be scanned either way.
  if (list.data === null) return null;
  const { prizes, more } = list.data;
  if (prizes.length === 0)
    return <StateView size="section" pose="coffee" title={t("crew.noPrize")} />;
  const count = formatNumber(prizes.length, language);
  return (
    <View style={s.list}>
      <AppText variant="label" accessibilityRole="header" style={s.count}>
        {t("operator.stationToday.waiting", { count: more ? isolatedLtr(`${count}+`) : count })}
      </AppText>
      <Rows>
        {prizes.map((prize) => (
          <PrizeRow key={prize.id} prize={prize} />
        ))}
      </Rows>
      {more ? (
        <Button
          kind="quiet"
          label={t("operator.inbox.more")}
          busy={list.retrying}
          onPress={list.readMore}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  list: { gap: 10 },
  count: { fontSize: 16, lineHeight: 28 },
  tags: { flexDirection: "row", marginTop: 4 },
  age: { fontSize: 14, lineHeight: 21 },
});
