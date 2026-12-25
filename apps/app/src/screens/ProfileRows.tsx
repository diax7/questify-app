import { type Achievement, type AchievementTier, type DailyStreak } from "@questify/shared";
import { router } from "expo-router";
import { useState, useSyncExternalStore } from "react";
import { StyleSheet, View } from "react-native";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { Art } from "#src/art/Art.tsx";
import { IDEA_ART, MEDAL_ART, QUEST_ART } from "#src/art/meaning.ts";
import type { Me } from "#src/auth/player.tsx";
import { useSignOut } from "#src/auth/use-sign-out.ts";
import { AppText } from "#src/components/AppText.tsx";
import { SpinningCoin } from "#src/components/motion.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { RowSwitch } from "#src/components/SwitchRow.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { useEvent } from "#src/event/EventContext.tsx";
import { eventName } from "#src/event/event-name.ts";
import { fetchMyTickets } from "#src/event/help.ts";
import { canLeave } from "#src/event/leave.ts";
import { useLeave } from "#src/event/use-leave.ts";
import { StreakSheet } from "#src/home/StreakSheet.tsx";
import { LANGUAGE_OPTIONS } from "#src/i18n/language.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { showAlert } from "#src/platform/alert.ts";
import { sounds } from "#src/platform/sound.ts";
import { useUnread } from "#src/push/unread-store.ts";
import { AchievementBadge } from "#src/questify/AchievementBadge.tsx";
import { fetchAchievements, fetchEventPage } from "#src/questify/questify-api.ts";
import { useRead } from "#src/questify/use-read.ts";
import { dailyStreakText } from "#src/streaks/daily-streak.ts";

/** Keeps a row as high as it will be, while its fact is still on the way. */
const COMING = "\u00a0";

const SHINIEST_FIRST: readonly AchievementTier[] = ["gold", "silver", "bronze"];

/** How many achievements stand at each tier: the medals a player holds, or how many there are to win. */
function Medals({ achievements }: Readonly<{ achievements: readonly Achievement[] }>) {
  const { t } = useI18n();
  const held = SHINIEST_FIRST.map((tier) => ({
    tier,
    count: achievements.filter((one) => one.tier === tier).length,
  })).filter(({ count }) => count > 0);
  if (held.length === 0)
    return (
      <AppText muted style={s.fact}>
        {t("me.of", { done: 0, total: achievements.length })}
      </AppText>
    );
  return (
    <View style={s.medals}>
      {held.map(({ tier, count }) => (
        <View
          key={tier}
          accessibilityRole="image"
          accessibilityLabel={`${t(`achievements.tier.${tier}`)}: ${count}`}
          style={s.medal}
        >
          <Art name={MEDAL_ART[tier]} size={20} />
          <AppText variant="label" style={s.fact}>
            {String(count)}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** The badge a player came furthest with; for a new player the first one there is to earn. */
function BestBadge({ achievements }: Readonly<{ achievements: readonly Achievement[] }>) {
  const { language } = useI18n();
  const best =
    SHINIEST_FIRST.map((tier) => achievements.find((one) => one.tier === tier)).find(
      (one) => one !== undefined,
    ) ?? achievements[0];
  return (
    <View style={s.badge}>
      {best === undefined ? null : (
        <AchievementBadge
          visualKey={best.visualKey}
          tier={best.tier}
          letter={Array.from(best.name[language])[0] ?? "?"}
          size={44}
        />
      )}
    </View>
  );
}

type Turn = Readonly<{ turn: string }>;

function BadgesRow({ turn }: Turn) {
  const { t } = useI18n();
  const badges = useRead(() => fetchAchievements(api.session), [turn]).data;
  return (
    <Row
      lead={<BestBadge achievements={badges ?? []} />}
      title={t("achievements.title")}
      facts={
        badges === null ? (
          <AppText style={s.fact}>{COMING}</AppText>
        ) : (
          <Medals achievements={badges} />
        )
      }
      onPress={() => router.push("/achievements")}
    />
  );
}

/** The book with the number of its stamps; "24+" when there are more than one answer holds. */
function BookRow({ turn }: Turn) {
  const { t } = useI18n();
  const page = useRead(
    () => fetchEventPage(api.session, { played: true, cursor: null }),
    [turn],
  ).data;
  const more = page?.nextCursor == null ? "" : "+";
  return (
    <Row
      art={QUEST_ART.passport.icon}
      title={t("passport.title")}
      note={page === null ? COMING : t("me.stamps", { count: `${page.events.length}${more}` })}
      onPress={() => router.push("/passport")}
    />
  );
}

/** Their days in a row; a tap says whether today counts already and how far the next reward is. */
function DaysRow({ streak }: Readonly<{ streak: DailyStreak }>) {
  const { t, language } = useI18n();
  const [open, setOpen] = useState(false);
  const { headline, detail } = dailyStreakText(streak, t, language);
  return (
    <>
      <Row
        art={IDEA_ART.streak}
        title={t("streak.title")}
        note={headline ?? detail}
        onPress={() => setOpen(true)}
      />
      <StreakSheet streak={streak} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** What a player has made theirs: their achievements, the book of their events, and their days in a row. */
export const OwnThings = ({ me, turn }: Readonly<{ me: Me }> & Turn) => (
  <Rows>
    <BadgesRow turn={turn} />
    <BookRow turn={turn} />
    {me.dailyStreak == null ? null : <DaysRow streak={me.dailyStreak} />}
  </Rows>
);

/** A number that waits for the player, inside its row. */
const Waiting = ({ count }: Readonly<{ count: number }>) =>
  count > 0 ? <Tag tone="bad" label={String(count)} /> : null;

function LanguageRow() {
  const { t, language, switchLanguage } = useI18n();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Row
        icon="globe-outline"
        title={t("settings.language")}
        note={LANGUAGE_OPTIONS.find((option) => option.code === language)?.name}
        onPress={() => setOpen(true)}
      />
      <Sheet visible={open} title={t("settings.language")} onClose={close}>
        <Rows>
          {LANGUAGE_OPTIONS.map(({ code, name }) => (
            <Row
              key={code}
              title={name}
              selected={code === language}
              onPress={() => (code === language ? close() : void switchLanguage(code))}
            />
          ))}
        </Rows>
      </Sheet>
    </>
  );
}

function SoundRow() {
  const { t } = useI18n();
  const on = useSyncExternalStore(sounds.subscribe, sounds.enabled, sounds.enabled);
  return (
    <Row
      icon={on ? "volume-medium-outline" : "volume-mute-outline"}
      title={t("journal.sounds")}
      end={
        <RowSwitch
          label={t("journal.sounds")}
          on={on}
          onChange={(value) => sounds.change(keyValueStore, value)}
        />
      }
    />
  );
}

/** How the app behaves for this player. A visitor has a language and sounds too. */
export function SettingRows({ signedIn }: Readonly<{ signedIn: boolean }>) {
  const { t } = useI18n();
  const unread = useUnread();
  return (
    <Rows>
      {signedIn ? (
        <Row
          icon="notifications-outline"
          title={t("notifications.title")}
          end={<Waiting count={unread} />}
          onPress={() => router.push("/notifications")}
        />
      ) : null}
      {signedIn ? (
        <Row
          icon="person-circle-outline"
          title={t("account.title")}
          onPress={() => router.push("/settings/account")}
        />
      ) : null}
      <LanguageRow />
      <SoundRow />
    </Rows>
  );
}

/** Whether the player has ever asked for help (T-310): only then there is a list of requests to open. */
const useTickets = (signedIn: boolean, turn: string) =>
  useRead(async () => (signedIn ? await fetchMyTickets(api.session, null) : []), [signedIn, turn])
    .data;

export function HelpRows({
  eventId,
  signedIn,
  answers,
  turn,
}: Readonly<{
  eventId: string | undefined;
  signedIn: boolean;
  /** How many answers wait unseen. */
  answers: number;
  turn: string;
}>) {
  const { t } = useI18n();
  const tickets = useTickets(signedIn, turn);
  return (
    <Rows>
      <Row
        icon="play-circle-outline"
        title={t("onboarding.replay")}
        onPress={() => router.push("/intro?replay=1")}
      />
      {signedIn ? (
        <Row
          icon="help-buoy-outline"
          title={t("help.open")}
          onPress={() => router.push(eventId === undefined ? "/help" : `/event/${eventId}/help`)}
        />
      ) : null}
      {answers > 0 || (tickets?.length ?? 0) > 0 ? (
        <Row
          icon="chatbubble-ellipses-outline"
          title={t("profile.requests")}
          end={<Waiting count={answers} />}
          onPress={() => router.push("/requests")}
        />
      ) : null}
      <Row
        icon="information-circle-outline"
        title={t("about.title")}
        onPress={() => router.push("/about")}
      />
    </Rows>
  );
}

function SignOutRow() {
  const { t } = useI18n();
  const signOut = useSignOut(() => router.replace("/home"));
  // FR-124: the question says what signing out does; cancelling keeps the player signed in.
  const ask = () =>
    showAlert(t("signOut.title"), t("signOut.body"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("signOut.confirm"), style: "destructive", onPress: signOut },
    ]);
  return <Row icon="log-out-outline" title={t("signOut.confirm")} onPress={ask} />;
}

/** Out of the account on this phone, and out of the event itself as long as it is not over (FR-1703). */
function WaysOutOfEvent() {
  const { t, language } = useI18n();
  const { eventId, events } = useEvent();
  const event = events?.find(({ id }) => id === eventId);
  const { leaving, ask } = useLeave(eventId, event === undefined ? "" : eventName(event, language));
  return (
    <Rows>
      <SignOutRow />
      {canLeave(event) ? (
        <Row
          icon="exit-outline"
          danger
          title={t("me.leave")}
          end={leaving ? <SpinningCoin size={22} /> : undefined}
          onPress={leaving ? undefined : ask}
        />
      ) : null}
    </Rows>
  );
}

/** The ways out, last on the page. */
export const WaysOut = ({ inEvent }: Readonly<{ inEvent: boolean }>) =>
  inEvent ? (
    <WaysOutOfEvent />
  ) : (
    <Rows>
      <SignOutRow />
    </Rows>
  );

const s = StyleSheet.create({
  badge: { width: 44, height: 44 },
  fact: { fontSize: 14, lineHeight: 21 },
  medals: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 21 },
  medal: { flexDirection: "row", alignItems: "center", gap: 4 },
});
