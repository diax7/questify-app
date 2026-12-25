import { formatLocalDate, withArabicComma } from "@questify/shared";
import { Platform } from "react-native";
import {
  daysSince,
  fallbackNameKey,
  localClock,
  localDay,
  readsAlike,
  type Device,
} from "#src/account/devices-flow.ts";
import type { LineIcon } from "#src/components/Row.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { daysLabel } from "#src/streaks/days.ts";

/** The device in the hand knows what it is, also when its sign-in has not said. */
function known(device: Device): Device["platform"] {
  if (device.platform !== null || !device.current) return device.platform;
  return Platform.OS === "ios" || Platform.OS === "android" || Platform.OS === "web"
    ? Platform.OS
    : null;
}

const ICONS = {
  ios: "phone-portrait-outline",
  android: "phone-portrait-outline",
  web: "globe-outline",
} as const satisfies Record<NonNullable<Device["platform"]>, LineIcon>;

export function deviceIcon(device: Device): LineIcon {
  const platform = known(device);
  return platform === null ? "laptop-outline" : ICONS[platform];
}

/** What a device is called, when it was signed in, and when it was last used, as the list and its question say it. */
export function useDeviceWords(all: readonly Device[]) {
  const { t, language } = useI18n();
  const nameOf = (device: Device): string =>
    device.model ?? t(fallbackNameKey({ platform: known(device) }));
  /** The time stands beside the date only where two devices would read alike without it. */
  const signedIn = (device: Device): string => {
    const at = new Date(device.signedInAt);
    const date = formatLocalDate(localDay(at), language);
    const whole = readsAlike(device, all, nameOf) ? `${date}, ${localClock(at)}` : date;
    return t("myDevices.signedIn", { date: withArabicComma(whole, language) });
  };
  /** "Last used today / yesterday / 3 days ago / 2 Nov 2026": a day, never a time. */
  const lastUsed = (device: Device): string => {
    const used = new Date(device.lastUsedAt);
    const days = daysSince(used, new Date());
    if (days === 0) return t("myDevices.usedToday");
    if (days === 1) return t("myDevices.usedYesterday");
    return days < 30
      ? t("myDevices.usedDaysAgo", { days: daysLabel(t, days, language) })
      : t("myDevices.usedOn", { date: formatLocalDate(localDay(used), language) });
  };
  return { nameOf, signedIn, lastUsed };
}

export type DeviceWords = ReturnType<typeof useDeviceWords>;
