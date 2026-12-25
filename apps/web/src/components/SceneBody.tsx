import type { EventTerms, Language, MessageKey } from "@questify/shared";
import type { ReactNode, RefObject } from "react";
import { CheersScene } from "#src/components/CheersScene.tsx";
import { CommunityScene } from "#src/components/CommunityScene.tsx";
import { FinaleScene } from "#src/components/FinaleScene.tsx";
import { JoinScene } from "#src/components/JoinScene.tsx";
import { PhotoScene } from "#src/components/PhotoScene.tsx";
import { PollScene } from "#src/components/PollScene.tsx";
import { LiveLine, RankingScene } from "#src/components/RankingScene.tsx";
import { SponsorLine, SponsorsScene } from "#src/components/SponsorsScene.tsx";
import type { SceneAnswer } from "#src/lib/big-screen.ts";
import type { Translate } from "#src/lib/language.ts";
import type { Board } from "#src/lib/screen-board.ts";
import type { RevealView } from "#src/lib/screen-reveal.ts";
import type { Show } from "#src/lib/screen-show.ts";

/** What a scene that comes back needs of its last turn: the photos and sponsor pages shown, and the ranking it left. */
export type SceneMemory = Readonly<{
  photo: RefObject<number>;
  sponsors: RefObject<number>;
  board: RefObject<Board | null>;
}>;

/** All that a scene is drawn from. */
export type SceneProps = Readonly<{
  answer: SceneAnswer;
  show: Show;
  reveal: RevealView;
  /** The code people type to join, or null where they cannot. */
  typed: string | null;
  memory: SceneMemory;
  terms: EventTerms;
  language: Language;
  t: Translate;
}>;

const FINALE_TITLES = {
  countdown: "screen.finale.title",
  push: "screen.finale.push",
  waiting: "screen.finale.title",
  reveal: "screen.finale.winners",
} as const satisfies Record<string, MessageKey>;

const TITLES = {
  ranking: "screen.ranking.title",
  community: "screen.community.title",
  poll: "screen.poll.title",
  photo: "screen.photo.title",
  sponsors: "venue.sponsors",
  cheers: "screen.cheers.title",
} as const satisfies Partial<Record<SceneAnswer["scene"], MessageKey>>;

/** What a scene is called at the top of the screen; the Join scene says it itself, in the middle. */
export function titleKeyOf(answer: SceneAnswer): MessageKey | undefined {
  if (answer.scene === "join") {
    return undefined;
  }
  return answer.scene === "finale"
    ? FINALE_TITLES[answer.finale?.phase ?? "waiting"]
    : TITLES[answer.scene];
}

/** The open scene, from its last answer. */
export function SceneBody(props: SceneProps) {
  const { answer, show, language, t } = props;
  switch (answer.scene) {
    case "ranking":
      return show.board === null ? null : (
        <RankingScene
          board={show.board}
          memory={props.memory.board}
          names={answer.names}
          terms={props.terms}
          language={language}
          t={t}
        />
      );
    case "finale":
    case "cheers":
      return <TimedScene {...props} answer={answer} />;
    case "community":
    case "poll":
      return <SharedScene {...props} answer={answer} />;
    default:
      return <EventScene {...props} answer={answer} />;
  }
}

type Answer<Scene extends SceneAnswer["scene"]> = Extract<SceneAnswer, { scene: Scene }>;
type PropsFor<Scene extends SceneAnswer["scene"]> = Readonly<
  Omit<SceneProps, "answer"> & { answer: Answer<Scene> }
>;

/** The scenes that run on the server's clock: the finale (T-307b) and Cheers (T-509). */
function TimedScene({ answer, reveal, language, t }: PropsFor<"finale" | "cheers">) {
  if (answer.scene === "finale") {
    return answer.finale === null ? null : (
      <FinaleScene
        finale={answer.finale}
        view={reveal}
        clockOffset={answer.clockOffset}
        language={language}
        t={t}
      />
    );
  }
  return answer.cheers === null ? null : (
    <CheersScene
      cheers={answer.cheers}
      clockOffset={answer.clockOffset}
      language={language}
      t={t}
    />
  );
}

/** The scenes everybody in the hall works on together: the goal and the poll. */
function SharedScene({ answer, language, t }: PropsFor<"community" | "poll">) {
  if (answer.scene === "community") {
    return answer.goal === null ? null : (
      <CommunityScene goal={answer.goal} language={language} t={t} />
    );
  }
  return answer.poll === null ? null : <PollScene poll={answer.poll} language={language} t={t} />;
}

/** The scenes that show the event itself: how to join, its photos and its sponsors. */
function EventScene({
  answer,
  typed,
  memory,
  language,
  t,
}: PropsFor<"join" | "photo" | "sponsors">) {
  switch (answer.scene) {
    case "join":
      return answer.code === null ? null : (
        <JoinScene code={answer.code} typed={typed} language={language} t={t} />
      );
    case "photo":
      return <PhotoScene photos={answer.photos} memory={memory.photo} t={t} />;
    case "sponsors":
      return (
        <SponsorsScene sponsors={answer.sponsors} memory={memory.sponsors} language={language} />
      );
  }
}

/** Who presents the event, where the team put the sponsors on this screen and there are some. */
function sponsorsLine({ show, language, t }: SceneProps): ReactNode {
  const given = show.kept.sponsors?.answer;
  return given?.scene !== "sponsors" ||
    given.shut !== null ||
    given.sponsors.length === 0 ? undefined : (
    <SponsorLine sponsors={given.sponsors} turn={show.turn} language={language} t={t} />
  );
}

/**
 * The line at the foot: what just changed in the ranking; the sponsors under the goal, the poll and the photos. It is
 * `undefined` for a scene that has the whole height, and null for one that keeps the line's place empty.
 */
export function footOf(props: SceneProps): ReactNode {
  const { answer, show, language, t } = props;
  switch (answer.scene) {
    case "ranking":
      return show.board === null ? null : (
        <LiveLine
          board={show.board}
          names={answer.names}
          recent={answer.recent}
          terms={props.terms}
          language={language}
          t={t}
        />
      );
    case "community":
    case "poll":
    case "photo":
      return sponsorsLine(props);
    default:
      return undefined;
  }
}
