import type { LocalizedText, MessageKey } from "@questify/shared";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "#src/i18n/provider.tsx";
import { feel } from "#src/operator/feel.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { ResultCover, type Result } from "#src/operator/ResultCover.tsx";
import type { Reply } from "#src/operator/scanner.ts";
import { DOUBLE_TAP_MS } from "#src/operator/station-flow.ts";

type Said = Readonly<{
  result: Result;
  at: number;
  turn: number;
  next: (() => void) | undefined;
}>;

/**
 * The answer to what an operator does on a page without a camera: over the whole page, heard and felt as a scan is, until
 * someone taps; then `next` goes on. `Answered` is the page with that answer over it.
 */
export function useAnswer() {
  const [said, setSaid] = useState<Said | null>(null);
  const say = (result: Result, next?: () => void) => {
    feel(result.look);
    setSaid((before) => ({ result, at: Date.now(), turn: (before?.turn ?? 0) + 1, next }));
  };
  const over =
    said === null ? null : (
      <ResultCover
        key={said.turn}
        result={said.result}
        onClear={() => {
          if (Date.now() - said.at < DOUBLE_TAP_MS) return;
          setSaid(null);
          said.next?.();
        }}
      />
    );
  return { say, over };
}

export type Say = ReturnType<typeof useAnswer>["say"];

export function Answered({ over, children }: Readonly<{ over: ReactNode; children: ReactNode }>) {
  return (
    <View style={s.page}>
      {/* While the answer stands there, a screen reader finds nothing of the page under it. */}
      <View aria-hidden={over !== null} style={s.page}>
        {children}
      </View>
      {over}
    </View>
  );
}

/** An operator's call that did not come to what was asked. */
export type Trouble = Readonly<{ kind: string; message?: LocalizedText | null; open?: boolean }>;

/**
 * What to say about it: the server's own words in red, or `unanswered` when there was no answer. Null when there is
 * nothing to say here because the person leaves operator mode: removed by the owner (FR-905), or signed out.
 */
export function useTrouble(
  unanswered: MessageKey = "crew.notSaved",
): (answer: Trouble) => Result | null {
  const { t, language } = useI18n();
  const { removed } = useOperator();
  return ({ kind, message }) => {
    if (kind === "removed") removed();
    if (kind === "signed_out") router.replace("/home");
    if (kind === "removed" || kind === "signed_out") return null;
    const why = kind === "refused" ? message?.[language] : undefined;
    return why === undefined ? { look: "lost", word: t(unanswered) } : { look: "red", word: why };
  };
}

/** Says it over the whole page, if there is anything to say. `unanswered` is the word for a read, which saves nothing. */
export function useTell(say: Say, unanswered?: MessageKey): (answer: Trouble) => void {
  const trouble = useTrouble(unanswered);
  return (answer) => {
    const result = trouble(answer);
    if (result !== null) say(result);
  };
}

/** Its words alone, for a line on the page (`Alarm`): a search or a question, where nothing was to be saved. */
export function useTroubleLine(
  unanswered: MessageKey = "state.failed",
): (answer: Trouble) => string | null {
  const trouble = useTrouble(unanswered);
  return (answer) => trouble(answer)?.word ?? null;
}

/** The same for a scanner: the scan did not count, with the reason when there is one, or the page is about to go. */
export function useNoReply(): (answer: Trouble) => Reply<never> {
  const trouble = useTrouble();
  return (answer) => {
    const said = trouble(answer);
    if (said === null) return { kind: "taken" };
    if (answer.kind !== "refused") return { kind: "lost" };
    return { kind: "refused", why: said.look === "red" ? said.word : undefined };
  };
}

const s = StyleSheet.create({ page: { flex: 1 } });
