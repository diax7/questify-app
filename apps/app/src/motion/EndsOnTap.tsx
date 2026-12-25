import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { StillContext } from "#src/motion/settings.ts";

/**
 * Around a celebration: the first touch anywhere in it takes every moving part to its end, and still does what it was
 * meant for, so nobody waits for a button. While it is not `active` a touch changes nothing. It fills its page; inside a
 * sheet, which is as high as what it holds, it `hugs` what plays in it.
 */
export function EndsOnTap({
  active = true,
  hugs = false,
  children,
}: Readonly<{ active?: boolean; hugs?: boolean; children: ReactNode }>) {
  const [still, setStill] = useState(false);
  const watch = () => {
    if (active) setStill(true);
    return false;
  };
  return (
    <StillContext.Provider value={still}>
      <View onStartShouldSetResponderCapture={watch} style={hugs ? null : s.fill}>
        {children}
      </View>
    </StillContext.Provider>
  );
}

const s = StyleSheet.create({ fill: { flex: 1 } });
