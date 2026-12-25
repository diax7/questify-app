import { dashboardHref, type HostOrigins } from "#src/lib/console-host.ts";
import type { Me } from "#src/lib/staff-api.ts";

/** Who is signed in, for the account menu at the end of the top bar. */
export type AccountInfo = Readonly<{
  /** null while the API cannot say who it is; the menu still signs out. */
  email: string | null;
  organizers: readonly Readonly<{ id: string; name: string }>[];
  /** The organizer whose pages are open. */
  organizerId?: string | undefined;
  /** What stands before a dashboard address: nothing, or the dashboard's origin on the console's own host (T-810d). */
  dashboard: string;
}>;

/** Someone is signed in, but the API did not answer. */
export const UNKNOWN_ACCOUNT: AccountInfo = { email: null, organizers: [], dashboard: "" };

export function accountOf(
  { email, memberships }: Pick<Me, "email" | "memberships">,
  place: Readonly<{ organizerId?: string }> = {},
): AccountInfo {
  return {
    ...UNKNOWN_ACCOUNT,
    ...place,
    email,
    organizers: memberships.map(({ organizerId, organizerName }) => ({
      id: organizerId,
      name: organizerName,
    })),
  };
}

/** The same person on a console page, whose links into the dashboard may lead to another host. */
export const onConsole = (account: AccountInfo, origins: HostOrigins): AccountInfo => ({
  ...account,
  dashboard: dashboardHref(origins, ""),
});
