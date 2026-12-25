import { useLocalSearchParams } from "expo-router";
import { ContactScreen } from "#src/account/ContactScreen.tsx";

/** The phone number or email of the account: `?channel=phone`, otherwise the email. */
export default function ContactRoute() {
  const { channel } = useLocalSearchParams();
  return <ContactScreen channel={channel === "phone" ? "phone" : "email"} />;
}
