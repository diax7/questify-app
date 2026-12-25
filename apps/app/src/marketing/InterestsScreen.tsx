import { MAX_PLAYER_INTERESTS } from "@questify/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Section } from "#src/components/Card.tsx";
import { Alarm, Button } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Note } from "#src/components/Note.tsx";
import { PickSheet } from "#src/components/PickSheet.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Choice } from "#src/marketing/InterestChoice.tsx";
import { inPairs } from "#src/marketing/interest-choice.ts";
import { useInterests, type Interests } from "#src/marketing/use-interests.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { useUnsaved } from "#src/screens/use-unsaved.ts";

type Lists = NonNullable<Interests["read"]["data"]>;

/** Up to eight interests: how many are taken stands beside the title, and when all are, the rest rest. */
function Chosen({ lists, mine }: Readonly<{ lists: Lists; mine: Interests }>) {
  const { t, language } = useI18n();
  const { chosen, busy, toggle } = mine;
  const [done, total] = [chosen.length, MAX_PLAYER_INTERESTS];
  const info = `${t("interests.limit", { max: total })}\n${t("interests.private")}`;
  return (
    <Section
      title={t("interests.heading")}
      info={info}
      end={
        <AppText variant="label" style={s.count} accessibilityLabel={t("me.of", { done, total })}>
          {`${done} / ${total}`}
        </AppText>
      }
    >
      <View style={s.lines}>
        {inPairs(lists.interests).map((pair) => (
          <View key={pair[0]?.id} style={s.line}>
            {pair.map(({ id, name }) => {
              const on = chosen.includes(id);
              return (
                <View key={id} style={s.half}>
                  <Choice
                    label={name[language]}
                    chosen={on}
                    disabled={busy || (!on && done >= total)}
                    onPress={() => toggle(id)}
                  />
                </View>
              );
            })}
            {pair.length === 1 ? <View style={s.half} /> : null}
          </View>
        ))}
      </View>
    </Section>
  );
}

/** The one city, and behind it all of them with a search. */
function City({ lists, mine }: Readonly<{ lists: Lists; mine: Interests }>) {
  const { t, language } = useI18n();
  const { cityId, busy, live } = mine;
  const [open, setOpen] = useState(false);
  const other = language === "ar" ? "en" : "ar";
  const cities = [
    { id: null, label: t("interests.noCity") },
    ...lists.cities.map(({ id, name }) => ({ id, label: name[language], also: name[other] })),
  ];
  const chosen = cities.find(({ id }) => id === cityId) ?? cities[0];
  return (
    <Section title={t("interests.city")}>
      <Rows>
        <Row
          icon="location-outline"
          title={chosen?.label ?? ""}
          onPress={() => (busy ? undefined : setOpen(true))}
        />
      </Rows>
      <PickSheet
        visible={open}
        title={t("interests.city")}
        choices={cities}
        chosen={cityId}
        search
        onChoose={live}
        onClose={() => setOpen(false)}
      />
    </Section>
  );
}

function Save({ mine: { notice, changed, busy, save } }: Readonly<{ mine: Interests }>) {
  const { t } = useI18n();
  return (
    <>
      {notice === null ? null : notice === "interests.saved" ? (
        <Note alert art={IDEA_ART.done} text={t(notice)} />
      ) : (
        <Alarm text={t(notice)} />
      )}
      <Button label={t("interests.save")} disabled={!changed} busy={busy} onPress={save} />
    </>
  );
}

function Own() {
  const { t } = useI18n();
  const mine = useInterests();
  const { read, changed } = mine;
  useUnsaved(changed);
  return (
    <Screen
      title={t("interests.title")}
      back="/settings/account"
      scroll
      pull={read}
      footer={read.data === null ? undefined : <Save mine={mine} />}
    >
      <Loaded read={read}>
        {(lists) => (
          <>
            <Chosen lists={lists} mine={mine} />
            <City lists={lists} mine={mine} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}

/**
 * Interests and city (FR-733): up to eight interests and one city from the seeded lists, private to the player. Saving
 * replaces both, so clearing every choice and saving clears them (the change is kept).
 */
export function InterestsScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  if (state.status === "signed_in") return <Own />;
  return (
    <Screen title={t("interests.title")} back="/settings/account" scroll>
      <ProfileGate />
    </Screen>
  );
}

const s = StyleSheet.create({
  lines: { gap: 8 },
  line: { flexDirection: "row", gap: 8 },
  half: { flex: 1 },
  count: { writingDirection: "ltr" },
});
