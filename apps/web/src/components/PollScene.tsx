import { formatNumber, type Language } from "@questify/shared";
import type { CSSProperties } from "react";
import { Picture, WholeText, sized } from "#src/components/VenueStage.tsx";
import { shareOf, type PollOption, type PollView } from "#src/lib/big-screen.ts";
import type { Translate } from "#src/lib/language.ts";
import { textFor } from "#src/lib/quests.ts";
import { lettersOf } from "#src/lib/text-length.ts";
import styles from "#src/components/scenes.module.css";

/** More answers than this stand in two columns on a wide screen. */
const ONE_COLUMN = 5;

/**
 * One row per answer: the answer with its share beside it, the votes at the far edge, and its bar under all of them, so
 * nobody has to follow a line across the hall. The rows share the height there is, so ten of them fit as well as two,
 * and the answers have one size: that of the longest, unless it is far longer than the others.
 */
function Answers({
  options,
  language,
}: Readonly<{ options: readonly PollOption[]; language: Language }>) {
  const most = Math.max(1, ...options.map((option) => option.votes));
  const many = options.length > ONE_COLUMN;
  const sizes = {
    "--rows": options.length,
    "--half-rows": Math.ceil(options.length / 2),
    "--longest": Math.max(1, ...options.map((option) => lettersOf(textFor(option.text, language)))),
  } as CSSProperties;
  return (
    <div className={`${styles.answers} ${many ? styles.many : ""}`} style={sizes}>
      {options.map((option, index) => {
        const share = shareOf(option.votes, options);
        return (
          <div key={index} className={styles.answer}>
            <p className={styles.answerText}>
              <WholeText text={textFor(option.text, language)} />
            </p>
            <b className={styles.answerShare}>{formatNumber(share, language)}%</b>
            <span className={styles.answerVotes}>{formatNumber(option.votes, language)}</span>
            <div className={styles.answerBar} aria-hidden="true">
              <div
                className={`${styles.fill} ${option.votes === most ? "" : styles.behind}`}
                style={{ inlineSize: `${share}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * The live poll (FR-634): the question, then a row per answer where the poll shows its results to a voter; where it does
 * not, an invitation to vote and the number of voters alone (FR-1613).
 */
export function PollScene({
  poll,
  language,
  t,
}: Readonly<{ poll: PollView; language: Language; t: Translate }>) {
  const title = textFor(poll.title, language);
  return (
    <div className={styles.poll}>
      <p className={styles.question} style={sized(title)} dir="auto">
        {title}
      </p>
      {poll.options === null ? (
        <div className={styles.ballot}>
          <Picture name="quest-vote" className={styles.ballotPicture} />
          <p className={styles.ballotWords}>
            {t(poll.closed ? "screen.poll.closed" : "screen.poll.open")}
          </p>
        </div>
      ) : (
        <Answers options={poll.options} language={language} />
      )}
      <p className={styles.numbers}>
        <span>{t("screen.poll.voters", { count: formatNumber(poll.voters, language) })}</span>
        {poll.options !== null && poll.closed ? <span>{t("screen.poll.final")}</span> : null}
      </p>
    </div>
  );
}
