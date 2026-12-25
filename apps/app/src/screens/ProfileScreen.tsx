import { EXPEDITION as c } from "@questify/shared";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "#src/api/app-session.ts";
import { usePull } from "#src/api/use-fresh.ts";
import { Guide } from "#src/art/Guide.tsx";
import { usePlayer, type Me } from "#src/auth/player.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Failed } from "#src/components/StateView.tsx";
import { Bell } from "#src/event/EventBar.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";
import { lockerPage } from "#src/questify/profile-api.ts";
import { useQuestifySync } from "#src/questify/QuestifySyncProvider.tsx";
import { useRead } from "#src/questify/use-read.ts";
import { Hall, OwnName } from "#src/screens/PlayerStage.tsx";
import { HelpRows, OwnThings, SettingRows, WaysOut } from "#src/screens/ProfileRows.tsx";
import { StagePage } from "#src/screens/StagePage.tsx";

const toLocker = () => router.push("/locker");

/** The one thing to do here: change how you look. It says when something new hangs in the locker. */
function LockerDoor({ turn }: Readonly<{ turn: string }>) {
  const { t } = useI18n();
  const page = useRead(() => lockerPage(api.session), [turn]).data;
  const fresh = page?.items.some((entry) => !entry.seen) === true;
  return (
    <Button
      label={t("locker.title")}
      after={fresh ? () => <NewMark /> : undefined}
      onPress={toLocker}
    />
  );
}

function NewMark() {
  const { t } = useI18n();
  return (
    <View style={s.fresh}>
      <AppText variant="label" maxFontSizeMultiplier={1.4} style={s.freshWord}>
        {t("me.new")}
      </AppText>
    </View>
  );
}

/** The stage of a visitor: the fennec keeps the place warm. */
const VisitorsHall = () => {
  const { t } = useI18n();
  return (
    <Hall look={null} over={(size) => <Guide pose="wave" size={size} />}>
      <View style={s.enter}>
        <Button label={t("signIn.start")} onPress={() => router.push("/sign-in")} />
      </View>
    </Hall>
  );
};

/** The player's own part of the page. While it is on its way the stage is lit and empty; it never pretends to be a guest's. */
function Own({
  me,
  failed,
  turn,
}: Readonly<{ me: Me | undefined; failed: boolean; turn: string }>) {
  const { reload } = usePlayer();
  if (me !== undefined)
    return (
      <>
        <LockerDoor turn={turn} />
        <OwnThings me={me} turn={turn} />
      </>
    );
  return failed ? <Failed onRetry={reload} size="section" /> : <ListSkeleton rows={3} tall={64} />;
}

/** What the page knows of its player. */
function useOwnPage() {
  const { state, reload } = usePlayer();
  const { syncNow, version } = useQuestifySync();
  const signedIn = state.status === "signed_in";
  const [pulls, setPulls] = useState(0);
  // Opening the profile asks the server to credit what was earned, so its badges are current (T-403).
  useFocusEffect(
    useCallback(() => {
      if (signedIn) syncNow();
    }, [signedIn, syncNow]),
  );
  const again = useCallback(async () => {
    setPulls((count) => count + 1);
    syncNow();
    await reload();
  }, [reload, syncNow]);
  return {
    pull: usePull(again),
    visitor: state.status === "signed_out",
    signedIn,
    me: signedIn ? state.me : undefined,
    failed: signedIn && state.me === undefined && state.waiting !== true,
    /** A new one lets everything on the page read again. */
    turn: `${version}/${pulls}`,
  };
}

type Place = Readonly<{ eventId: string | undefined }>;

/** A tab of an event has that event's bar over the stage. */
const headOf = (eventId: string | undefined, outside: Outside) =>
  eventId === undefined ? outside : "event";
type Outside = Exclude<Parameters<typeof StagePage>[0]["head"], "event">;

/** Who is not signed in finds the way in, and everything that needs no account. */
function VisitorsPage({ eventId }: Place) {
  const { t } = useI18n();
  return (
    <StagePage head={headOf(eventId, { title: t("nav.profile") })} stage={<VisitorsHall />}>
      <SettingRows signedIn={false} />
      <HelpRows eventId={eventId} signedIn={false} answers={0} turn="" />
    </StagePage>
  );
}

/** The player on their stage, or the empty stage while they are on their way. */
const OwnStage = ({ me }: Readonly<{ me: Me | undefined }>) =>
  me === undefined ? (
    <Hall look={null} />
  ) : (
    <Hall look={{ name: me.avatar, ...me }} level={me.questify?.level} onPress={toLocker}>
      <OwnName me={me} />
    </Hall>
  );

/**
 * The player's own page (FR-701): their character on its stage, their name, level and next reward on the floor before it,
 * and everything else in quiet rows. The same page stands outside events and as a tab in one, where it also has the way
 * out of that event (FR-1703). Help, settings and signing out stay in reach when the profile itself could not be read.
 */
export function ProfileScreen({ eventId }: Readonly<{ eventId?: string }>) {
  const { t } = useI18n();
  const { me, visitor, signedIn, failed, turn, pull } = useOwnPage();
  if (visitor) return <VisitorsPage eventId={eventId} />;
  return (
    <StagePage
      head={headOf(eventId, { title: t("nav.profile"), action: <Bell /> })}
      pull={signedIn ? pull : undefined}
      stage={<OwnStage me={me} />}
    >
      <Own me={me} failed={failed} turn={turn} />
      <SettingRows signedIn={signedIn} />
      <HelpRows eventId={eventId} signedIn={signedIn} answers={me?.help?.unread ?? 0} turn={turn} />
      {signedIn ? <WaysOut inEvent={eventId !== undefined} /> : null}
    </StagePage>
  );
}

const s = StyleSheet.create({
  enter: { width: "100%", maxWidth: 300, paddingTop: 4 },
  fresh: { borderRadius: 11, paddingHorizontal: 9, paddingVertical: 1, backgroundColor: c.gleam },
  freshWord: { color: c.ink, fontSize: 13, lineHeight: 20 },
});
