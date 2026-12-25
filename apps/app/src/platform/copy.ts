import { setStringAsync } from "expo-clipboard";

/** The one way to the phone's clipboard for something to take along, such as a code. False when the phone refused. */
export const copyText = (text: string): Promise<boolean> => setStringAsync(text).catch(() => false);
