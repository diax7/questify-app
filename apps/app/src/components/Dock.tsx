import { platform } from "#src/platform/current.ts";
import { dockDirection, dockRole, dockSelection, dockStyle } from "#src/platform/tab-bar-style.ts";
import { EXPEDITION as c, type MessageKey } from "@questify/shared";
import type { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText } from "#src/components/AppText.tsx";
import { Art } from "#src/art/Art.tsx";
import { ART, type ArtName } from "#src/art/registry.ts";
import { BAR, LABEL, labelRoom, placeIn } from "#src/components/dock-label.ts";
import { Lift } from "#src/components/Highlights.tsx";
import { RAISED, ScanButton } from "#src/components/ScanButton.tsx";
import { TextRoom } from "#src/components/TextRoom.tsx";
import { Directed } from "#src/i18n/Directed.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

export type BarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

export type Destination = Readonly<{
  name: string;
  title: MessageKey;
  /** Null while it is not known yet: its place stays free. Scan has none: it draws its own round button. */
  icon?: ArtName | null;
  badge?: number | undefined;
}>;

/** The picture of a destination: the current one lifts once and stands in the light, the others rest. */
function TabPicture({ active, name }: Readonly<{ active: boolean; name: ArtName | null }>) {
  if (name === null) return <View style={s.picture} />;
  return (
    <Lift cue={active ? name : undefined}>
      <View style={s.picture}>
        {active ? <View style={s.sun} /> : null}
        <Art name={name} size={active ? 33 : 29} style={active ? undefined : s.resting} />
      </View>
    </Lift>
  );
}

/** How far the names in the bar follow the phone's text size: all by the same, and none out of its place. */
function useLabelRoom(tabs: readonly Destination[], scan: MessageKey): number {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const mid = tabs.findIndex((tab) => tab.name === "scan");
  const drawn = (tab: Destination) => tab.icon !== undefined;
  const [before, after] = [tabs.slice(0, mid).filter(drawn), tabs.slice(mid + 1).filter(drawn)];
  return labelRoom(
    [scan, ...[...before, ...after].map((tab) => tab.title)].map((key) => t(key)),
    placeIn(width, Math.max(before.length, after.length)),
  );
}

/** The two equal rails keep Scan at the physical center. Screens own the destinations and access rules. */
export function Dock({
  state,
  navigation,
  tabs,
  scan,
  onScan,
  scanOff,
}: BarProps & {
  tabs: readonly Destination[];
  scan: MessageKey;
  onScan: () => void;
  /** Nothing can be scanned now: the button rests, and the rest of the bar stays as it is. */
  scanOff?: boolean;
}) {
  const { t, rtl } = useI18n();
  const { bottom } = useSafeAreaInsets();
  const role = platform === "web" ? "button" : "tab";
  const room = useLabelRoom(tabs, scan);
  const mid = tabs.findIndex((tab) => tab.name === "scan");
  const buttons = tabs.map(({ name, title, icon, badge }) => {
    if (name === "scan" || icon === undefined) return null;
    const route = state.routes.find((r) => r.name === name);
    if (!route) return null;
    const active = state.routes[state.index]?.key === route.key;
    const go = () => {
      const e = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
      if (!active && !e.defaultPrevented) navigation.navigate(name);
    };
    return (
      <Pressable
        accessibilityRole={role}
        accessibilityLabel={badge === undefined ? t(title) : t(title) + " · " + badge}
        {...dockSelection(platform, active)}
        key={name}
        onPress={go}
        style={({ pressed }) => [s.item, pressed && s.pressed]}
      >
        <TabPicture active={active} name={icon} />
        {badge !== undefined ? (
          <View style={s.badge}>
            <AppText variant="label" style={s.count}>
              {badge}
            </AppText>
          </View>
        ) : null}
        <AppText variant="label" style={[s.text, active && s.active]}>
          {t(title)}
        </AppText>
      </Pressable>
    );
  });
  return (
    <Directed
      testID="dock"
      {...dockRole(platform)}
      direction={dockDirection(rtl)}
      style={[s.bar, dockStyle(platform, bottom)]}
    >
      <Image
        source={ART["pattern-sadu"]}
        resizeMode="repeat"
        accessible={false}
        importantForAccessibility="no"
        style={s.weave}
      />
      <TextRoom most={room}>
        <View style={s.row}>
          <View style={s.rail}>{buttons.slice(0, mid)}</View>
          <View style={s.slot}>
            <ScanButton label={t(scan)} onPress={onScan} off={scanOff === true} />
          </View>
          <View style={s.rail}>{buttons.slice(mid + 1)}</View>
        </View>
      </TextRoom>
    </Directed>
  );
}

const s = StyleSheet.create({
  count: { color: c.cream, fontSize: 11, lineHeight: 16 },
  badge: {
    position: "absolute",
    top: 3,
    end: "12%",
    paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: c.error,
  },
  bar: {
    backgroundColor: c.cream,
    borderTopWidth: 1,
    borderColor: c.rule,
    boxShadow: "0 -5px 18px #63411C14",
  },
  // A line of woven sadu closes the page, as the border of a tent does.
  weave: { position: "absolute", top: 0, left: 0, right: 0, width: "100%", height: 5 },
  row: {
    width: "100%",
    alignSelf: "center",
    maxWidth: BAR.widest,
    flexDirection: "row",
    alignItems: "stretch",
    paddingHorizontal: BAR.side,
    minHeight: 68,
  },
  rail: { flex: 1, flexDirection: "row", paddingTop: 5 },
  item: {
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    flex: 1,
    minHeight: 62,
  },
  picture: { width: 44, height: 34, alignItems: "center", justifyContent: "center" },
  resting: { opacity: 0.72 },
  sun: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F2C15A30",
    boxShadow: "0 0 9px 3px #F2C15A33",
  },
  // Scan stands on the edge of the bar, over the page.
  slot: { width: BAR.scan, maxWidth: BAR.scanWidest, marginTop: -RAISED },
  pressed: { opacity: 0.7, transform: [{ scale: 0.95 }] },
  text: { fontSize: LABEL, lineHeight: 17, textAlign: "center", color: c.shade },
  active: { color: c.pine },
});
