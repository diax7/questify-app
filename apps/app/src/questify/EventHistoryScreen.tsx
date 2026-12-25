import { formatLocalDate, type OwnEvent } from "@questify/shared";
import { router } from "expo-router";
import { StyleSheet, Image, View } from "react-native";
import { coverArt, rankArt } from "#src/art/meaning.ts";
import { ART } from "#src/art/registry.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { PASSPORT_LOGO } from "#src/event/organizer-images.ts";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { leadsTo, wordsIn } from "#src/questify/PassportSection.tsx";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { useQuestifySync } from "#src/questify/QuestifySyncProvider.tsx";
import { stampState, stateText } from "#src/questify/stamps.ts";
import { useEventPages } from "#src/questify/use-read.ts";

/** As wide as every picture that leads a row. */
const THUMB = 44;

/** The event's own logo, or the place Questify gives an event without one. The row says which event it is. */
const Thumb = ({ event }: Readonly<{ event: OwnEvent }>) => (
  <View aria-hidden>
    <OrganizerImage
      eventId={event.eventId}
      imageId={event.logo === true ? PASSPORT_LOGO : null}
      label=""
      resizeMode="contain"
      style={s.thumb}
      fallback={
        <View style={s.thumb}>
          <Image
            source={ART[coverArt({ id: event.eventId, name: event.name })]}
            resizeMode="cover"
            style={s.cover}
          />
        </View>
      }
    />
  </View>
);

const LEFT = {
  left: "eventHistory.left",
  removed: "eventHistory.removed",
  banned: "eventHistory.banned",
} as const;

/** How the event stands for this player: that they are no longer in it, or their place in it. */
function Standing({ event }: Readonly<{ event: OwnEvent }>) {
  const { t } = useI18n();
  if (event.memberStatus !== "active")
    return (
      <Tag
        tone={event.memberStatus === "left" ? "calm" : "bad"}
        label={t(LEFT[event.memberStatus])}
      />
    );
  const state = stampState(event);
  const { key, params } = stateText(state);
  const medal = state.kind === "final" ? rankArt(state.rank) : null;
  return (
    <Tag
      tone={state.kind === "live" ? "hot" : "calm"}
      label={t(key, params)}
      {...(medal === null ? {} : { art: medal })}
    />
  );
}

function EventLine({ event }: Readonly<{ event: OwnEvent }>) {
  const { language } = useI18n();
  const where = event.city === null ? null : wordsIn(event.city, language);
  const facts = [formatLocalDate(event.date, language), where].filter((part) => part !== null);
  return (
    <Row
      lead={<Thumb event={event} />}
      title={wordsIn(event.name, language)}
      note={facts.join(" · ")}
      facts={
        <View style={s.standing}>
          <Standing event={event} />
        </View>
      }
      onPress={leadsTo(event)}
    />
  );
}

function Own() {
  const { t } = useI18n();
  const { version } = useQuestifySync();
  const pages = useEventPages(false, [version]);
  return (
    <Screen title={t("eventHistory.title")} back="/profile" scroll pull={pages}>
      <Loaded read={{ ...pages, data: pages.rows }}>
        {(events) =>
          events.length === 0 ? (
            <StateView
              pose="search"
              title={t("eventHistory.empty")}
              action={{ label: t("nav.explore"), onPress: () => router.replace("/explore") }}
            />
          ) : (
            <Rows>
              {events.map((event) => (
                <EventLine key={event.eventId} event={event} />
              ))}
            </Rows>
          )
        }
      </Loaded>
      {pages.more === null ? null : pages.moreFailed ? (
        <Failed onRetry={pages.more} busy={false} size="section" />
      ) : (
        <Button kind="quiet" label={t("locker.more")} onPress={pages.more} />
      )}
    </Screen>
  );
}

/** Every event you joined, newest first (FR-701): yours alone, never shown to another player. */
export function EventHistoryScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  if (state.status === "signed_in") return <Own />;
  return (
    <Screen title={t("eventHistory.title")} back="/profile" scroll>
      <ProfileGate />
    </Screen>
  );
}

const s = StyleSheet.create({
  thumb: { width: THUMB, height: THUMB, borderRadius: 12, overflow: "hidden" },
  cover: { width: "100%", height: "100%" },
  standing: { paddingTop: 5 },
});
