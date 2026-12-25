import type { MessageKey } from "@questify/shared";
import type { LineIcon } from "#src/components/Row.tsx";
import type { TagTone } from "#src/components/Tag.tsx";
import type { DeviceKind, MyDevice } from "#src/operator/devices.ts";

/** What a paired browser is called, and the line icon of the thing it runs on. */
export const DEVICE: Readonly<Record<DeviceKind, Readonly<{ icon: LineIcon; name: MessageKey }>>> =
  {
    station: { icon: "tv-outline", name: "device.kind.station" },
    kiosk: { icon: "tablet-portrait-outline", name: "device.kind.kiosk" },
    screen: { icon: "desktop-outline", name: "device.kind.screen" },
  };

/** The colour of `deviceStatusKey`: it works, it waits, or it is over. */
export const deviceTone = ({ paused, status }: Pick<MyDevice, "paused" | "status">): TagTone =>
  status === "active" ? (paused ? "hot" : "good") : "calm";
