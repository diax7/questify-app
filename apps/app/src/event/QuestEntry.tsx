import type { ComponentType } from "react";
import { CodeEntry } from "#src/event/CodeEntry.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { GameEntry } from "#src/event/GameEntry.tsx";
import { LocationEntry } from "#src/event/LocationEntry.tsx";
import { MeetEntry } from "#src/event/MeetEntry.tsx";
import { PassportEntry } from "#src/event/PassportEntry.tsx";
import { QuizEntry } from "#src/event/QuizEntry.tsx";
import { ShareEntry } from "#src/event/ShareEntry.tsx";
import { SubmissionEntry } from "#src/event/SubmissionEntry.tsx";
import { SurveyEntry } from "#src/event/SurveyEntry.tsx";
import { Verification } from "#src/event/Verification.tsx";
import { VoteEntry } from "#src/event/VoteEntry.tsx";

/** Where each kind of quest is played. A Map, so no name a server sends can reach a prototype. */
const ENTRIES: ReadonlyMap<string, ComponentType<EntryProps>> = new Map<
  string,
  ComponentType<EntryProps>
>([
  ["enter_code", CodeEntry],
  ["submission", SubmissionEntry],
  ["vote", VoteEntry],
  ["quiz", QuizEntry],
  ["survey", SurveyEntry],
  ["share", ShareEntry],
  ["passport", PassportEntry],
  ["location", LocationEntry],
  ["meet", MeetEntry],
  ["game", GameEntry],
]);

/** The part of a quest's page where it is played; a kind without one of its own is proven at a place or by a person. */
export function QuestEntry(props: EntryProps) {
  const Entry = ENTRIES.get(props.quest.type) ?? Verification;
  return <Entry {...props} />;
}
