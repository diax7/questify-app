"use client";

import {
  PUSH_TOPICS,
  pushTopicsSchema,
  type Language,
  type MessageKey,
  type PushTopic,
  type PushTopics,
} from "@questify/shared";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useFlip } from "#src/components/organizer/use-flip.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { FieldGroup, Switch } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Section } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

/** The topics as the app's Settings names them, so a player sees the same words the organizer chose from. */
const TOPIC_TITLE = {
  announcements: "pushTopic.announcements",
  rank: "pushTopic.rank",
  community: "pushTopic.community",
  reminders: "pushTopic.reminders",
} as const satisfies Record<PushTopic, MessageKey>;

const PATH = "/push-defaults";

const readTopics = (body: unknown): PushTopics | undefined => pushTopicsSchema.safeParse(body).data;

/** One topic: saved as soon as it moves, and its message takes it back. */
function Topic({
  language,
  api,
  topic,
  topics,
}: Readonly<{ language: Language; api: string; topic: PushTopic; topics: PushTopics }>) {
  const t = useTranslator(language);
  const { on, busy, flip } = useFlip(language, api, {
    path: PATH,
    on: topics[topic],
    payload: (next) => ({ [topic]: next }),
  });
  return (
    <Switch
      label={t(TOPIC_TITLE[topic])}
      checked={on}
      aria-busy={busy}
      onChange={(changed) => void flip(changed.target.checked)}
    />
  );
}

/**
 * Which notification topics start on for the event's players (T-510, FR-1836). It decides only what a player who has not
 * chosen the topic gets; a player's own choice always wins. `path` is the address of these switches in the API.
 */
export function PushDefaultsPanel({
  language,
  path,
}: Readonly<{ language: Language; path: string }>) {
  const t = useTranslator(language);
  const api = path.slice(0, -PATH.length);
  const { state, reload } = useEventRead(path, readTopics, api);
  return (
    <Section
      titleId="push-defaults-title"
      title={t("pushDefaults.title")}
      info={infoTip(t, "pushDefaults.hint")}
    >
      {state.kind === "loading" ? <Skeleton label={t("common.loading")} shape="form" /> : null}
      {state.kind === "failed" ? <Failed language={language} retry={() => void reload()} /> : null}
      {state.kind === "ready" ? (
        <FieldGroup layout="choices">
          {PUSH_TOPICS.map((topic) => (
            <Topic key={topic} language={language} api={api} topic={topic} topics={state.value} />
          ))}
        </FieldGroup>
      ) : null}
    </Section>
  );
}
