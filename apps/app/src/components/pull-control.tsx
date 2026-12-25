import { EXPEDITION as c } from "@questify/shared";
import { Platform, RefreshControl } from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import type { Tone } from "#src/components/Tone.tsx";

/**
 * Pull to refresh for a list of its own: `<FlatList {...pullControl(read)} />`. `Screen` and `EventScreen` take `pull` and
 * do it themselves. `under` is how much of the list's top a bar covers, so the turning circle comes out below it, and
 * `tone` is what it turns on. A browser has no such gesture; there a page reads again when it is looked at and on return.
 */
export function pullControl(pull: Pull | undefined, under = 0, tone: Tone = "paper") {
  if (pull === undefined || Platform.OS === "web") return {};
  return {
    refreshControl: (
      <RefreshControl
        refreshing={pull.pulling}
        onRefresh={pull.pull}
        tintColor={tone === "night" ? c.gleam : c.pine}
        colors={[c.pine]}
        progressBackgroundColor={c.ivory}
        progressViewOffset={under}
      />
    ),
  };
}
