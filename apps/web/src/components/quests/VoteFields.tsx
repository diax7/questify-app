"use client";

import { useState } from "react";
import { Segments } from "#src/components/event/Choices.tsx";
import { Fold } from "#src/components/event/Fold.tsx";
import { ImageField, useImagesOn } from "#src/components/ImageField.tsx";
import { QuestNumber, numberIn, type QuestPart } from "#src/components/quests/quest-part.tsx";
import { WordRows } from "#src/components/quests/WordRows.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { isRecord } from "#src/lib/is-record.ts";
import { LEAST_CHOICES, MOST, listIn, newItem, type Item } from "#src/lib/quest-config.ts";
import { pollChange } from "#src/lib/quest-form-rules.ts";
import { Checkbox, FieldGroup } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";

const CHOICES = [
  { value: "one", word: "quests.poll.one" },
  { value: "several", word: "quests.poll.several" },
] as const;

const RESULTS = [
  { value: "after_vote", word: "quests.poll.afterVote" },
  { value: "at_close", word: "quests.poll.atClose" },
  { value: "never", word: "quests.poll.never" },
] as const;

/** How a live poll runs once it is sent (T-306, FR-239 to FR-242). What everybody votes by stays after that. */
function PollFields({ part, live }: Readonly<{ part: QuestPart; live: Record<string, unknown> }>) {
  const { place, form, busy } = part;
  const t = useTranslator(place.language);
  const { config, pollSent } = form.draft;
  const set = (change: object) => form.configure({ ...config, live: { ...live, ...change } });
  const locked = pollSent ? infoTip(t, "quests.poll.sentLocked") : undefined;
  return (
    <>
      <Segments
        legend={t("quests.poll.choices")}
        info={locked}
        options={CHOICES.map(({ value, word }) => ({ value, label: t(word) }))}
        value={live["choices"] === "several" ? "several" : "one"}
        disabled={busy || pollSent}
        change={(choices) => set({ choices })}
      />
      <Segments
        legend={t("quests.poll.results")}
        info={infoTip(t, "quests.poll.resultsInfo")}
        options={RESULTS.map(({ value, word }) => ({ value, label: t(word) }))}
        value={RESULTS.find(({ value }) => value === live["results"])?.value ?? "after_vote"}
        disabled={busy}
        change={(results) => set({ results })}
      />
      <QuestNumber
        part={part}
        field="pollMinutes"
        label={t("editors.quest.pollMinutes")}
        info={locked}
        value={numberIn(live, "minutes")}
        disabled={pollSent}
        change={(minutes) => set({ minutes })}
      />
    </>
  );
}

/** A small picture for each option, where the server keeps pictures (ADR-190). */
function OptionPictures({
  part,
  options,
}: Readonly<{ part: QuestPart; options: readonly Item[] }>) {
  const { place, form, busy } = part;
  const { language } = place;
  const t = useTranslator(language);
  const { config } = form.draft;
  return useImagesOn() ? (
    <Fold
      title={t("editors.quest.pictures")}
      open={options.some(({ image }) => image !== undefined)}
    >
      <FieldGroup layout="columns">
        {options.map(({ id, text, image }, at) => (
          <ImageField
            key={id}
            language={language}
            purpose="icon"
            label={
              text[language] ??
              text.ar ??
              text.en ??
              t("quests.quiz.rightChoice", { number: at + 1 })
            }
            value={image ?? null}
            disabled={busy}
            onChange={(next) =>
              form.configure({
                ...config,
                options: options.map((one) =>
                  one.id === id
                    ? { id, text: one.text, ...(next === null ? {} : { image: next }) }
                    : one,
                ),
              })
            }
          />
        ))}
      </FieldGroup>
    </Fold>
  ) : null;
}

/** Whether a vote is a live poll. It stays what it is once it was sent, and while a flash quest runs. */
function LiveSwitch({ place, form, busy }: QuestPart) {
  const t = useTranslator(place.language);
  const { draft, before } = form;
  const [wasFlash, setWasFlash] = useState(false);
  return (
    <Checkbox
      label={t("liveOps.livePoll")}
      info={infoTip(t, "quests.poll.live")}
      checked={draft.config["live"] !== undefined}
      disabled={busy || draft.pollSent || draft.flashRunning}
      onChange={({ target: { checked } }) => {
        form.set(pollChange(checked, draft, before, wasFlash));
        setWasFlash(checked && draft.flash);
      }}
    />
  );
}

/** A vote (T-302): two to ten options; a live one is sent from the list and closes by itself. */
export function VoteFields(part: QuestPart) {
  const { place, form } = part;
  const t = useTranslator(place.language);
  const { config } = form.draft;
  const options = listIn(config, "options");
  const live = config["live"];
  return (
    <>
      <FieldGroup legend={t("quests.vote.options")} info={infoTip(t, "quests.poll.helper")}>
        <WordRows
          part={part}
          label={t("quests.vote.options")}
          nameOf={(number) => t("quests.quiz.rightChoice", { number })}
          fieldOf={(id) => `option:${id}`}
          items={options}
          least={LEAST_CHOICES}
          most={MOST.options}
          addLabel={t("quests.vote.addOption")}
          removeLabel={(number) => t("quests.vote.removeOption", { number })}
          make={newItem}
          change={(next) => form.configure({ ...config, options: next })}
        />
      </FieldGroup>
      <OptionPictures part={part} options={options} />
      <LiveSwitch {...part} />
      {isRecord(live) ? <PollFields part={part} live={live} /> : null}
    </>
  );
}
