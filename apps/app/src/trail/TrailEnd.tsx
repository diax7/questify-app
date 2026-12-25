import { Animated, StyleSheet, View } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import type { StateAction } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { Changed } from "#src/trail/Changed.tsx";
import { At, Words } from "#src/trail/Scene.tsx";
import { SPANS, brought, type Playing } from "#src/trail/trail-moment.ts";

/** How wide the gate stands, and its shape. */
const [WIDE, SHAPE] = [264, 1.5];
const FOOT = 4 + WIDE / SHAPE;

/** The gate at the end of the road. It opens when every quest is done, with the way on from here. */
export function TrailEnd({
  width,
  height,
  open,
  way,
  playing,
}: Readonly<{
  width: number;
  /** Of its row. */
  height: number;
  open: boolean;
  /** Where a player goes who has done everything. */
  way: StateAction | undefined;
  playing: Playing | undefined;
}>) {
  const { t } = useI18n();
  const wide = Math.min(width, WIDE);
  return (
    <>
      <At
        box={{ x: (width - wide) / 2, y: 4, width: wide, height: wide / SHAPE }}
        style={open ? null : s.shut}
      >
        <Changed
          from={IDEA_ART.shut}
          to={IDEA_ART.open}
          done={open}
          playing={playing}
          span={SPANS.next}
          size={wide}
          aspect={SHAPE}
        />
      </At>
      {open ? (
        <Words box={{ x: 0, y: FOOT + 6, width, height: height - FOOT - 18 }} style={s.words}>
          <Animated.View style={[s.said, { opacity: brought(playing, SPANS.next, [0, 1]) }]}>
            <AppText variant="title" accessibilityRole="header" style={s.title}>
              {t("town.allDone")}
            </AppText>
            {way === undefined ? null : (
              <View style={s.way}>
                <Button {...way} />
              </View>
            )}
          </Animated.View>
        </Words>
      ) : null}
    </>
  );
}

const s = StyleSheet.create({
  shut: { opacity: 0.8 },
  words: { alignItems: "center" },
  said: { alignItems: "center", gap: 10, alignSelf: "stretch" },
  title: { fontSize: 21, lineHeight: 32, textAlign: "center" },
  way: { width: "100%", maxWidth: 280 },
});
