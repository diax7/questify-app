import { router, useLocalSearchParams } from "expo-router";
import { HELP_ART } from "#src/art/meaning.ts";
import { usePlayer } from "#src/auth/player.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { RequestCard } from "#src/event/Requests.tsx";
import { useAnsweredFirst } from "#src/help/use-answered-first.ts";
import { useAnswers } from "#src/help/use-requests.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";

function Own() {
  const { t } = useI18n();
  const { ticket: named } = useLocalSearchParams<{ ticket?: string }>();
  const mine = useAnswers();
  const data = useAnsweredFirst(mine.data);
  return (
    <Screen title={t("profile.requests")} back="/help" scroll pull={mine}>
      <Loaded read={{ ...mine, data }} outline={<ListSkeleton rows={3} tall={132} />}>
        {(tickets) =>
          tickets.length === 0 ? (
            <StateView
              art={HELP_ART.question}
              title={t("help.none")}
              action={{ label: t("help.title"), onPress: () => router.push("/help") }}
            />
          ) : (
            tickets.map((ticket) => (
              <RequestCard key={ticket.id} ticket={ticket} withEvent named={ticket.id === named} />
            ))
          )
        }
      </Loaded>
    </Screen>
  );
}

/**
 * Your requests (T-310): those of every event and their answers, so a player who left or was removed, and cannot open the
 * event, still reads them. A new answer stands first. A notice about an answer names its request (`ticket`): the page opens there.
 */
export function RequestsScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  if (state.status !== "signed_out") return <Own />;
  return (
    <Screen title={t("profile.requests")} back="/help" scroll>
      <ProfileGate />
    </Screen>
  );
}
