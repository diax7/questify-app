import { useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useSignal } from "#src/api/signal.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { Avatar } from "#src/components/Avatar.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { Alarm, Button, Field } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { isolatedName } from "#src/event/full-name.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { refusalSaid, type FoundPlayer } from "#src/operator/award.ts";
import { findPlayerToAward } from "#src/operator/operator-api.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { Person } from "#src/operator/Person.tsx";
import type { ScannedPlayer } from "#src/operator/station.ts";
import { useTroubleLine, type Trouble } from "#src/operator/use-answer.tsx";
import { useHere } from "#src/operator/use-every.ts";

/** The person an award goes to, as every operator page shows one. */
export type Chosen = Readonly<{ found: FoundPlayer; player: ScannedPlayer }>;

/** Looks one member up by exact name or number (FR-308): a tap on someone just scanned, or typed words. */
function useFind(onFound: (chosen: Chosen) => void) {
  const { t } = useI18n();
  const { eventId, recent } = useOperator();
  const troubleLine = useTroubleLine();
  const here = useHere();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const refused = (answer: Trouble & Readonly<{ code?: string }>): string | null => {
    const said = answer.code === undefined ? undefined : refusalSaid(answer.code, {});
    return said === undefined ? troubleLine(answer) : t(said.key, said.params);
  };
  /** The full name (FR-1842): an older server gives it with a scan alone, so it is known of who just stood here. */
  const nameOf = ({ username, fullName }: FoundPlayer) =>
    fullName ?? recent.find((one) => one.username === username)?.fullName ?? null;

  const find = async (query: string) => {
    if (busy !== null || query === "") return;
    setBusy(query);
    setProblem(null);
    const answer = await findPlayerToAward(api.session, eventId, query);
    if (!here.current) return;
    setBusy(null);
    if (answer.kind !== "found") return setProblem(refused(answer));
    const found = answer.player;
    if (found === null) return setProblem(t("crew.nobody"));
    if (!found.active) return setProblem(t("operator.award.inactive"));
    const { username, avatar } = found;
    onFound({ found, player: { username, avatar, fullName: nameOf(found) } });
  };
  return { busy, problem, find, forget: () => setProblem(null) };
}

/** The last few people who stood here: most awards are for one of them. */
function Recent({ off, find }: Readonly<{ off: boolean; find: (query: string) => Promise<void> }>) {
  const { recent } = useOperator();
  if (recent.length === 0) return null;
  return (
    <Rows>
      {recent.map(({ username, avatar, fullName }) => (
        <Row
          key={username}
          lead={<Avatar name={avatar} username={username} size={44} />}
          title={isolatedLtr(`@${username}`)}
          note={fullName === null ? undefined : isolatedName(fullName)}
          onPress={off ? undefined : () => void find(username)}
        />
      ))}
    </Rows>
  );
}

/** Who gets it: one of the last people scanned, or anyone by name or number. Once chosen, only they stand here. */
export function AwardWho({
  chosen,
  choose,
}: Readonly<{ chosen: Chosen | null; choose: (chosen: Chosen | null) => void }>) {
  const { t } = useI18n();
  const lost = useSignal() === "lost";
  const [query, setQuery] = useState("");
  const { busy, problem, find, forget } = useFind((found) => {
    setQuery("");
    choose(found);
  });
  const typed = query.trim();
  if (chosen !== null)
    return (
      <Section
        title={t("operator.award.find")}
        action={{ label: t("shift.search"), onPress: () => choose(null) }}
      >
        <Card>
          <Person row player={chosen.player} />
        </Card>
      </Section>
    );
  return (
    <Section title={t("operator.award.find")}>
      <Recent off={lost} find={find} />
      <Field
        label={t("operator.award.findHint")}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        editable={busy === null}
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          forget();
        }}
        onSubmitEditing={() => void find(typed)}
      />
      {problem === null ? null : <Alarm text={problem} />}
      <Button
        kind="quiet"
        label={t("operator.award.search")}
        busy={busy !== null}
        disabled={lost || typed === ""}
        onPress={() => void find(typed)}
      />
    </Section>
  );
}
