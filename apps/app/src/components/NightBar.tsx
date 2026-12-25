import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";

/** Light signs at the phone's top edge while a dark page is the one being looked at. */
export function NightBar() {
  return useIsFocused() ? <StatusBar style="light" /> : null;
}

/** And dark signs for a light page that stands over a dark one, such as a seal over the camera. */
export function DayBar() {
  return useIsFocused() ? <StatusBar style="dark" /> : null;
}
