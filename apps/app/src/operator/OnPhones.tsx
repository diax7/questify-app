import { Redirect } from "expo-router";

/**
 * What the browser has in place of every page of operator mode, and of the invitation to a team: staff work is done on a
 * phone (T-803). `metro.config.js` puts it there, so the pages themselves are in the phones' builds alone.
 */
export default function OnPhones() {
  return <Redirect href="/home" />;
}
