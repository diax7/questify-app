"use client";

import {
  questRatingScoresSchema,
  questScorePercent,
  type QuestRatingScore,
} from "@questify/shared";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { requestJson } from "#src/lib/post-json.ts";

const NO_SCORES: ReadonlyMap<string, QuestRatingScore> = new Map();
const Scores = createContext<ReadonlyMap<string, QuestRatingScore>>(NO_SCORES);

/**
 * Reads the event's quest ratings once for what stands under it (FR-1211: each quest shows the score its ratings give).
 * It is information only, so a failed read shows none and no message.
 */
export function QuestScoresScope({
  organizerId,
  eventId,
  children,
}: Readonly<{ organizerId: string; eventId: string; children: ReactNode }>) {
  const [scores, setScores] = useState(NO_SCORES);
  useEffect(() => {
    let current = true;
    void requestJson("GET", `/v1/organizers/${organizerId}/events/${eventId}/quest-ratings`).then(
      (result) => {
        const parsed = result.ok ? questRatingScoresSchema.safeParse(result.body) : null;
        if (current && parsed?.success === true) {
          setScores(new Map(parsed.data.scores.map((score) => [score.questId, score])));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [organizerId, eventId]);
  return <Scores value={scores}>{children}</Scores>;
}

/** What players thought of a quest: its thumbs, and how many in a hundred liked it; null for one nobody rated. */
export function useQuestScore(
  questId: string,
): Readonly<{ up: number; down: number; percent: number }> | null {
  const score = useContext(Scores).get(questId);
  const percent = score === undefined ? null : questScorePercent(score);
  return score === undefined || percent === null ? null : { ...score, percent };
}
