import { Share } from "react-native";

/** How the share sheet was left: sent on to somebody, put away, or it did not open at all. */
export type ShareEnd = "shared" | "closed" | "failed";

/** Every phone has a share sheet. */
export const canShare = (): boolean => true;

/** Opens the phone's share sheet with a text. Android cannot tell whether it was put away, and says it was shared. */
export async function openShareSheet(text: string): Promise<ShareEnd> {
  try {
    const { action } = await Share.share({ message: text });
    return action === Share.sharedAction ? "shared" : "closed";
  } catch {
    return "failed";
  }
}
