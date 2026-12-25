import type { DailyLanguage } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useBottomEdge } from "#src/components/PageBody.tsx";
import { KEY_ROWS } from "#src/daily/keyboard.ts";
import { boardFor, keysHeight, type WordBoard } from "#src/daily/word-board.ts";
import { NO_ROWS } from "#src/daily/word-rows.ts";
import { WordGrid } from "#src/daily/WordGrid.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Loading } from "#src/motion/Skeleton.tsx";

/**
 * The word's place on the page: the board above, the keys or the result below. The room is measured, and both are made to
 * fit it, so all of it is seen at once (PG-21). It scrolls only for a result in very large letters.
 */
export function WordRoom({
  language,
  board: drawBoard,
  below,
}: Readonly<{
  language: DailyLanguage;
  board: (board: WordBoard) => ReactNode;
  below?: (board: WordBoard) => ReactNode;
}>) {
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState<number | null>(null);
  const keys = KEY_ROWS[language];
  const board = height === null ? null : boardFor({ width: Math.min(width, 820), height }, keys);
  return (
    <View
      onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
      style={[s.room, { marginBottom: useBottomEdge() }]}
    >
      {board === null ? null : (
        <ScrollView
          alwaysBounceVertical={false}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.table}
        >
          <View style={[s.middle, { paddingBottom: board.between }]}>{drawBoard(board)}</View>
          <View style={{ minHeight: keysHeight(board, keys.length) }}>{below?.(board)}</View>
        </ScrollView>
      )}
    </View>
  );
}

/** The word while it is on its way: the board where it will stand, still without a letter. */
export function WordOutline() {
  const { language } = useI18n();
  return (
    <WordRoom
      language={language}
      board={(board) => (
        <Loading>
          <WordGrid
            rows={NO_ROWS}
            turning={null}
            won={null}
            fresh={false}
            refusals={0}
            busy={false}
            {...{ language, board }}
          />
        </Loading>
      )}
    />
  );
}

const s = StyleSheet.create({
  // To the edges of the page, so the keys are as wide as the phone allows.
  room: { flex: 1, marginHorizontal: -18 },
  table: { flexGrow: 1 },
  middle: { flexGrow: 1, justifyContent: "center" },
});
