import { StyleSheet } from "react-native";
import { SESSION_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { doorTime, type DoorSession } from "#src/operator/session-door.ts";

/** When a session is, and who may come in: everyone, or those who registered. Two facts, each on a line of its own. */
export function useSessionFacts(): (
  session: DoorSession,
) => Readonly<{ when: string; who: string }> {
  const { t } = useI18n();
  const { event } = useOperator();
  const zone = event?.timezone ?? "Asia/Riyadh";
  return (session) => {
    const free = session.access === "open" || session.walkIns;
    return { when: doorTime(session, zone), who: t(free ? "shift.walkIns" : "shift.registered") };
  };
}

/** The sessions whose door is open now. */
export function SessionRows({
  sessions,
  chosen,
  onPick,
}: Readonly<{
  sessions: readonly DoorSession[];
  chosen?: string | undefined;
  onPick: (session: DoorSession) => void;
}>) {
  const { language } = useI18n();
  const facts = useSessionFacts();
  return (
    <Rows>
      {sessions.map((session) => {
        const { when, who } = facts(session);
        return (
          <Row
            key={session.id}
            art={SESSION_ART[session.kind]}
            title={textIn(session.title, language)}
            note={when}
            facts={<AppText style={s.who}>{who}</AppText>}
            selected={session.id === chosen}
            onPress={() => onPick(session)}
          />
        );
      })}
    </Rows>
  );
}

const s = StyleSheet.create({ who: { fontSize: 16, lineHeight: 24 } });
