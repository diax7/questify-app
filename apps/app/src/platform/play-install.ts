import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

/** Limit the handoff to the single ExpoApplication method it needs. It has no access to push capabilities. */
type InstallReader = { getInstallReferrerAsync?: () => Promise<string> };
export async function playInstallReferrer(os: string = Platform.OS): Promise<string | null> {
  if (os !== "android") return null;
  const app = requireOptionalNativeModule<InstallReader>("ExpoApplication");
  return app?.getInstallReferrerAsync?.() ?? null;
}
