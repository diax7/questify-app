"use client";

import type { Language, QuestType } from "@questify/shared";
import { useState } from "react";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useProblems } from "#src/components/organizer/use-problems.ts";
import { readMapPlace } from "#src/lib/map-place.ts";
import { copyOf, startingConfig, type Config } from "#src/lib/quest-config.ts";
import { typeChangePatch } from "#src/lib/quest-form-rules.ts";
import { questProblems, refusedQuest, type QuestProblems } from "#src/lib/quest-problems.ts";
import {
  blankQuest,
  hasPlace,
  questDraftOf,
  type QuestDraft,
  type QuestView,
} from "#src/lib/quests.ts";

/** What a form starts from: a quest that is there, a copy of one, or nothing yet in one of the stages. */
export type QuestStart = Readonly<{
  /** Null for a new one. */
  quest: QuestView | null;
  /** The quest a new one is copied from. */
  like: QuestView | null;
  /** The stage a new one goes into. */
  stageId: string;
}>;

const same = (one: QuestDraft, other: QuestDraft): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

function firstDraft({ quest, like, stageId }: QuestStart, zone: string): QuestDraft {
  if (quest !== null) {
    return questDraftOf(quest, zone);
  }
  return like === null ? blankQuest(stageId) : copyOf(questDraftOf(like, zone));
}

/** What was pasted for the place holds none: saving would leave the quest without the pin somebody thinks it has. */
const lostLink = (link: string, { type }: QuestDraft): boolean =>
  hasPlace(type) && link.trim() !== "" && readMapPlace(link) === null;

/** What the form finds wrong by itself. */
const ownProblems = (draft: QuestDraft, link: string): QuestProblems => ({
  ...questProblems(draft),
  ...(lostLink(link, draft) ? { mapLink: { says: "studio.details.noPlace" } } : {}),
});

/** The form of one quest as it is typed. A new one chooses its kind first, and can change it until it is saved. */
export function useQuestForm(language: Language, start: QuestStart) {
  const zone = useEventZone();
  const [before, setBefore] = useState(() => firstDraft(start, zone));
  const [draft, setDraft] = useState(before);
  const [kind, setKind] = useState((start.quest ?? start.like)?.type ?? null);
  const [choosing, setChoosing] = useState(kind === null);
  const [link, setLink] = useState("");
  const problems = useProblems(language, draft, ownProblems(draft, link), (body) =>
    refusedQuest(body, draft),
  );
  const set = (patch: Partial<QuestDraft>) => setDraft((now) => ({ ...now, ...patch }));
  return {
    ...problems,
    draft,
    before,
    zone,
    dirty: !same(draft, before) || lostLink(link, draft),
    set,
    /** The link to a map as it was pasted; the place in it goes into the pin. */
    link,
    typeLink: (text: string) => {
      setLink(text);
      const found = readMapPlace(text);
      if (found !== null) {
        set({ placeLat: found.lat, placeLng: found.lng });
      }
    },
    /** Changes what its kind holds of its own. */
    configure: (config: Config) => set({ config }),
    /** The kind that was chosen; null until then. */
    kind,
    /** The kinds stand there to choose from. */
    choosing,
    changeKind: () => setChoosing(true),
    choose: (chosen: QuestType) => {
      setChoosing(false);
      // The same kind again changes nothing that was typed.
      if (chosen === kind) {
        return;
      }
      const patch = { repeatCap: 1, ...typeChangePatch(chosen, startingConfig(chosen)) };
      setKind(chosen);
      set(patch);
      // The questions and options a kind starts with are nothing somebody typed.
      setBefore((now) => ({ ...now, ...patch }));
    },
  };
}

export type QuestForm = ReturnType<typeof useQuestForm>;
