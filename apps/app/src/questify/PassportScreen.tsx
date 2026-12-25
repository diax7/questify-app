import { router } from "expo-router";
import { usePlayer } from "#src/auth/player.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Screen } from "#src/components/Screen.tsx";
import { Failed } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Bone, Loading } from "#src/motion/Skeleton.tsx";
import { Book } from "#src/questify/Book.tsx";
import { OwnPassport } from "#src/questify/PassportSection.tsx";
import { ProfileGate } from "#src/questify/ProfileGate.tsx";
import { useQuestifySync } from "#src/questify/QuestifySyncProvider.tsx";
import { STAMP } from "#src/questify/StampRing.tsx";
import { useEventPages } from "#src/questify/use-read.ts";

const Coming = () => (
  <Loading>
    <Book>
      {[0, 1, 2, 3].map((place) => (
        <Bone key={place} width={STAMP} height={STAMP} radius={STAMP / 2} />
      ))}
    </Book>
  </Loading>
);

function Own() {
  const { t } = useI18n();
  const { version } = useQuestifySync();
  const pages = useEventPages(true, [version]);
  return (
    <Screen title={t("passport.title")} back="/profile" scroll pull={pages}>
      <Loaded read={{ ...pages, data: pages.rows }} outline={<Coming />}>
        {(events) => <OwnPassport events={events} more={pages.more} />}
      </Loaded>
      {pages.moreFailed && pages.more !== null ? (
        <Failed onRetry={pages.more} busy={false} size="section" />
      ) : null}
      <Rows>
        <Row title={t("eventHistory.title")} onPress={() => router.push("/event-history")} />
      </Rows>
    </Screen>
  );
}

/** The Event Passport as a page of its own (FR-709): the book of stamps, and the way to every event ever joined. */
export function PassportScreen() {
  const { t } = useI18n();
  const { state } = usePlayer();
  if (state.status === "signed_in") return <Own />;
  return (
    <Screen title={t("passport.title")} back="/profile" scroll>
      <ProfileGate />
    </Screen>
  );
}
