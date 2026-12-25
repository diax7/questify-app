import { useState } from "react";
import { StyleSheet } from "react-native";
import { api } from "#src/api/app-session.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Loaded } from "#src/components/Loaded.tsx";
import { ChoiceList } from "#src/event/ChoiceList.tsx";
import type { EntryProps } from "#src/event/entry.ts";
import { castVote, fetchVote, type VoteView } from "#src/event/plays.ts";
import { PollEntry } from "#src/event/PollEntry.tsx";
import { PollResults } from "#src/event/PollResults.tsx";
import { fetchPoll, type PollView } from "#src/event/polls.ts";
import { SendButton } from "#src/event/SendButton.tsx";
import { useSending } from "#src/event/sending.ts";
import { useRefusal } from "#src/event/use-refusal.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { useRead } from "#src/questify/use-read.ts";

const useVote = (questId: string) =>
  useRead(async () => (await fetchVote(api.session, questId)) ?? null, [questId]);

/** What the player voted, for a vote without results. */
function OwnVote({ view }: Readonly<{ view: VoteView }>) {
  const { t, language } = useI18n();
  const mine = view.options.find((option) => view.mine.includes(option.id));
  return mine === undefined ? null : (
    <AppText variant="label" style={s.mine}>
      {t("play.vote.yours", { option: textIn(mine.text, language) })}
    </AppText>
  );
}

/** One choice, one vote (FR-207). */
function Ballot({ quest, view, onPaid, onRefused }: EntryProps & Readonly<{ view: VoteView }>) {
  const { t } = useI18n();
  const { busy, send } = useSending();
  const [chosen, setChosen] = useState<string | null>(null);
  const { refuse, ...refusal } = useRefusal();
  const vote = async (option: string) => {
    refuse(null);
    const answer = await send(option, (key) => castVote(api.session, quest.id, [option], key));
    if (answer === null) return;
    if (answer.kind === "voted") {
      onPaid(answer);
      return;
    }
    refuse(answer);
    onRefused(answer);
  };
  return (
    <>
      <ChoiceList
        choices={view.options}
        chosen={chosen === null ? [] : [chosen]}
        disabled={busy}
        onChoose={setChosen}
      />
      <SendButton
        refusal={refusal}
        label={t("play.vote.send")}
        busy={busy}
        disabled={chosen === null}
        onPress={() => chosen !== null && void vote(chosen)}
      />
    </>
  );
}

function PlainVote(entry: EntryProps) {
  const read = useVote(entry.quest.id);
  return (
    <Loaded read={read} size="section" rows={3}>
      {(view) =>
        view.mine.length > 0 ? <OwnVote view={view} /> : <Ballot {...entry} view={view} />
      }
    </Loaded>
  );
}

const isPoll = (view: PollView | VoteView): view is PollView => "results" in view;

/** A vote that is over: a live poll with its results, or the player's own choice. */
function VoteBefore({ quest: { id, livePoll } }: Pick<EntryProps, "quest">) {
  const { data } = useRead<PollView | VoteView>(async () => {
    const poll = livePoll ? await fetchPoll(api.session, id) : "not_live";
    if (typeof poll === "object") return poll;
    return (await fetchVote(api.session, id)) ?? null;
  }, [id, livePoll]);
  if (data === null) return null;
  return isPoll(data) ? <PollResults view={data} /> : <OwnVote view={data} />;
}

/** A vote quest (FR-207): one the organizer opens live is a poll, with its clock and everybody's results. */
export function VoteEntry(entry: EntryProps) {
  const { quest, onPaid, onRefused } = entry;
  if (quest.state !== "open") return <VoteBefore quest={quest} />;
  return quest.livePoll ? (
    <PollEntry
      questId={quest.id}
      onPaid={(_quest, answer, more) => onPaid(answer, more)}
      onRefused={onRefused}
    />
  ) : (
    <PlainVote {...entry} />
  );
}

const s = StyleSheet.create({ mine: { textAlign: "center" } });
