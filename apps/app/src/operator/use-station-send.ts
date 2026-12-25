import { api } from "#src/api/app-session.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import { decided } from "#src/operator/answers.ts";
import { scanFor } from "#src/operator/operator-api.ts";
import { useOperator, type PickedStation } from "#src/operator/OperatorContext.tsx";
import type { Result } from "#src/operator/ResultCover.tsx";
import { stationWords } from "#src/operator/results.ts";
import type { Reply } from "#src/operator/scanner.ts";
import { useNoReply } from "#src/operator/use-answer.tsx";

/**
 * Sends a code to the picked station and puts its answer into words. Today's count follows the green answer. A scan that
 * went out `again` may be in the server's number already, so there the server is asked and the phone does not add.
 */
export function useStationSend({ questId, title }: PickedStation) {
  const { t, language } = useI18n();
  const { met, practice, stations } = useOperator();
  const noReply = useNoReply();
  return async (code: string, idempotencyKey: string, again: boolean): Promise<Reply<Result>> => {
    const answer = await scanFor(practice)(api.session, { questId, code, idempotencyKey });
    if (answer.kind !== "result") {
      const reply = noReply(answer);
      return reply.kind === "refused" ? { ...reply, open: !decided(answer) } : reply;
    }
    const { player, color } = answer.result;
    if (player !== null) met(player);
    const shown = stationWords(answer, textIn(title, language), { t, language });
    if (color !== "green" || answer.practice) return { kind: "shown", shown };
    const after = () => (again ? stations.refresh() : stations.counted(questId));
    return { kind: "shown", shown, after };
  };
}
