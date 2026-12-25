import { useCallback, useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { Alarm } from "#src/components/Controls.tsx";
import { useBring } from "#src/components/PageBody.tsx";
import { Fold } from "#src/motion/Fold.tsx";
import { beat } from "#src/motion/timing.ts";

/** The room between the parts of a step. */
export const STEP_GAP = 14;

/** Brings a part of the page into view once it has kept its size for a moment: it may still be opening its room. */
function useBroughtIn(words: string | undefined) {
  const place = useRef<View>(null);
  const bring = useBring();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settle = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => bring(place.current, "whole"), beat.wait);
  }, [bring]);
  useEffect(() => {
    if (words === undefined) clearTimeout(timer.current);
    else settle();
  }, [words, settle]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { place, onLayout: words === undefined ? undefined : settle };
}

/**
 * What came of the last try, in the column of a step. It opens its own room and brings its own gap, so the field above
 * it glides and never jumps; on a small phone the page goes far enough that it can be read over the keyboard. `line` is
 * for a few words.
 */
export function Said({
  words,
  line = false,
}: Readonly<{ words: string | undefined; line?: boolean }>) {
  const last = useRef(words);
  if (words !== undefined) last.current = words;
  const { place, onLayout } = useBroughtIn(words);
  return (
    <View ref={place} collapsable={false} onLayout={onLayout} style={s.room}>
      <Fold open={words !== undefined}>
        <View style={s.under}>
          <Alarm line={line} text={last.current ?? ""} />
        </View>
      </Fold>
    </View>
  );
}

const s = StyleSheet.create({
  room: { marginTop: -STEP_GAP },
  under: { paddingTop: STEP_GAP },
});
