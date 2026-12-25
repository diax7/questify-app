import type { PublicProfile } from "@questify/shared";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { Section } from "#src/components/Card.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { goBack } from "#src/components/PageHeader.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { PublicAchievements } from "#src/questify/AchievementsSection.tsx";
import { PublicPassport } from "#src/questify/PassportSection.tsx";
import { seePlayer } from "#src/questify/profile-api.ts";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { useBlock } from "#src/questify/use-block.ts";
import { useRead } from "#src/questify/use-read.ts";
import type { Look } from "#src/screens/CharacterStage.tsx";
import { PlayerMenu } from "#src/screens/PlayerMenu.tsx";
import { Hall, LevelLine } from "#src/screens/PlayerStage.tsx";
import { StagePage } from "#src/screens/StagePage.tsx";

const lookOf = ({ username, character, frame, title }: PublicProfile): Look =>
  "starter" in character
    ? { name: character.starter, username, equipment: { character: null, frame, title } }
    : { name: "", username, equipment: { character, frame, title } };

/** Their character on the stage, and their level on the floor before it. The stage is lit and empty until they are here. */
const TheirStage = ({ player }: Readonly<{ player: PublicProfile | null }>) =>
  player === null ? (
    <Hall look={null} />
  ) : (
    <Hall look={lookOf(player)} level={player.level.number}>
      <LevelLine level={player.level.number} title={player.level.title} />
    </Hall>
  );

const Coming = () => (
  <Loading>
    <View style={s.coming}>
      {[0, 1, 2, 3, 4].map((badge) => (
        <Bone key={badge} width={76} height={76} radius={38} />
      ))}
    </View>
  </Loading>
);

type Seen = Readonly<{
  username: string;
  /** The event their name was seen in, from its ranking. */
  eventId: string | undefined;
}>;

/** A long name is written smaller, so it stays on its line beside the two buttons. */
const LONG = 13;

/** What stands in place of somebody the reader has blocked: that they are, and the way back. */
function Blocked({
  username,
  coming,
  onUnblock,
}: Pick<Seen, "username"> &
  Readonly<{
    /** It is taken back, and the player's page is on its way. */
    coming: boolean;
    onUnblock: () => void;
  }>) {
  const { t } = useI18n();
  const { busy, undo } = useBlock(username, onUnblock);
  return (
    <Screen title={t("profile.public")} back scroll>
      <StateView
        pose="guard"
        title={t("block.done", { name: isolatedLtr(`@${username}`) })}
        action={{ label: t("block.undo"), kind: "quiet", busy: busy || coming, onPress: undo }}
      />
    </Screen>
  );
}

/** Nobody is there, or nobody the reader may see: the way on is the way they came. */
function Gone() {
  const { t } = useI18n();
  return (
    <Screen title={t("profile.public")} back scroll>
      <StateView
        pose="search"
        title={t("profile.unavailable")}
        action={{ label: t("common.back"), kind: "quiet", onPress: () => goBack() }}
      />
    </Screen>
  );
}

function Theirs({ username, eventId, own }: Seen & Readonly<{ own: boolean }>) {
  const { t } = useI18n();
  const read = useRead(() => seePlayer(api.session, username), []);
  // At once when it was done here; opened again later, the page hears of it from the reader's own list.
  const [blocked, setBlocked] = useState(false);
  const found = read.data;
  if (blocked || found === "blocked")
    return (
      <Blocked
        username={username}
        coming={read.retrying}
        onUnblock={() => {
          setBlocked(false);
          read.retry();
        }}
      />
    );
  if (found === "gone") return <Gone />;
  const name = found?.username ?? username;
  return (
    <StagePage
      head={{
        title: isolatedLtr(`@${name}`),
        fine: name.length > LONG,
        back: true,
        action:
          found === null || own ? undefined : (
            <PlayerMenu
              username={found.username}
              eventId={eventId}
              onBlock={() => setBlocked(true)}
            />
          ),
      }}
      pull={read}
      stage={<TheirStage player={found} />}
    >
      <Loaded read={{ ...read, data: found }} outline={<Coming />} size="section">
        {({ achievements, passport }) => (
          <>
            <Section title={t("achievements.title")}>
              <PublicAchievements tiers={achievements} />
            </Section>
            <Section title={t("passport.title")}>
              <PublicPassport stamps={passport} />
            </Section>
          </>
        )}
      </Loaded>
    </StagePage>
  );
}

/**
 * What a player shows to others (FR-701, FR-709): their character on its stage, their level, achievements and stamps, and
 * for anybody else than themselves the way to report or block them (FR-1411, FR-1415).
 */
export function PublicProfileScreen() {
  const { username, event } = useLocalSearchParams<{ username: string; event?: string }>();
  const { state } = usePlayer();
  const { t } = useI18n();
  if (state.status !== "signed_in")
    return (
      <Screen title={t("profile.public")} back scroll>
        <ProfileGate />
      </Screen>
    );
  return (
    <Theirs
      key={username}
      username={username}
      eventId={event}
      own={state.me?.username.toLowerCase() === username.toLowerCase()}
    />
  );
}

const s = StyleSheet.create({
  coming: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 16 },
});
