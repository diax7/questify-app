"use client";

import { joinFieldLabel, joinOptionLabel, type Language } from "@questify/shared";
import { Fragment } from "react";
import { Awaited, type Needed } from "#src/components/organizer/Awaited.tsx";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import {
  LetIn,
  PlayerChips,
  playerItems,
  usePlayerFacts,
  type PlayerActs,
} from "#src/components/players/PlayerRow.tsx";
import styles from "#src/components/players/players.module.css";
import { PointsRecord } from "#src/components/players/PointsRecord.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { isOutside, type EventPlayer, type JoinAnswer } from "#src/lib/event-players.ts";
import { handleOf } from "#src/lib/players.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { FactList, Stack } from "#src/ui/Section.tsx";

/** Who it is at a glance: their picture, their points, and when they joined. */
function Glance({ language, player }: Readonly<{ language: Language; player: EventPlayer }>) {
  const { currency, points, at } = usePlayerFacts(language, player);
  return (
    <div className={styles.glance}>
      <Avatar
        name={player.avatar}
        frame={player.frame}
        username={player.username ?? ""}
        size={72}
      />
      <div>
        {points === null ? null : <strong className={styles.points}>{points}</strong>}
        <Facts facts={[points === null ? null : currency, at]} />
      </div>
    </div>
  );
}

/** What they answered on the join card. */
function JoinAnswers({
  language,
  answers,
}: Readonly<{ language: Language; answers: readonly JoinAnswer[] }>) {
  const t = useTranslator(language);
  return answers.length === 0 ? null : (
    <DrawerPart title={t("players.answers")}>
      <FactList label={t("players.answers")}>
        {answers.map((answer) => (
          <Fragment key={answer.fieldId}>
            <dt>{joinFieldLabel(answer, language)}</dt>
            <dd dir="auto">
              {answer.choice === null
                ? answer.value
                : joinOptionLabel({ id: answer.value, ...answer.choice }, language)}
            </dd>
          </Fragment>
        ))}
      </FactList>
    </DrawerPart>
  );
}

/** The one thing done most with them, always in sight: let them in, or give them points. */
function MainAct({
  language,
  player,
  acts,
}: Readonly<{ language: Language; player: EventPlayer; acts: PlayerActs }>) {
  const t = useTranslator(language);
  if (isOutside(player)) {
    return <LetIn language={language} player={player} answers={acts.answers} />;
  }
  return (
    <Button changes variant="primary" onClick={() => acts.give(player)}>
      {t("studio.menu.give")}
    </Button>
  );
}

/**
 * One person of the event: their points and where each came from, what they answered when they joined, and what the team
 * can do about them (T-207, T-208). `player` is null while somebody a link names is still looked for.
 */
export function PlayerDrawer({
  language,
  api,
  player,
  read,
  acts,
  close,
}: Readonly<{
  language: Language;
  api: string;
  player: EventPlayer | null;
  /** The search for them. */
  read: Needed;
  acts: PlayerActs;
  close: () => void;
}>) {
  const t = useTranslator(language);
  if (player === null) {
    return (
      <Drawer language={language} title={t("studio.menu.players")} close={close}>
        <Awaited language={language} read={read}>
          {null}
        </Awaited>
      </Drawer>
    );
  }
  const acting = isOutside(player) || acts.gives(player);
  return (
    <Drawer
      language={language}
      title={<bdi>{handleOf(player.username, language)}</bdi>}
      state={<PlayerChips language={language} player={player} />}
      menu={playerItems(player, acts, t)}
      close={close}
      busy={acts.answers.busy}
      about={player.id}
      foot={acting ? <MainAct language={language} player={player} acts={acts} /> : undefined}
    >
      <Stack>
        <Glance language={language} player={player} />
        <JoinAnswers language={language} answers={player.answers} />
        {isOutside(player) ? null : (
          <DrawerPart title={t("awards.record")}>
            <PointsRecord
              language={language}
              api={api}
              player={{ enrollmentId: player.id, username: player.username }}
            />
          </DrawerPart>
        )}
      </Stack>
    </Drawer>
  );
}
