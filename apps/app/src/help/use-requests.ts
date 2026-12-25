import { api } from "#src/api/app-session.ts";
import { fetchMyTickets, markSeen, type MyTicket } from "#src/event/help.ts";
import { useRead } from "#src/questify/use-read.ts";

/** Every request of the player, of every event and to Questify, the newest first. */
export const useRequests = () =>
  useRead<readonly MyTicket[]>(async () => (await fetchMyTickets(api.session, null)) ?? null, []);

/** The same, where the answers on them are read: showing them is seeing them, so the server is told. */
export const useAnswers = () =>
  useRead<readonly MyTicket[]>(async () => {
    const tickets = await fetchMyTickets(api.session, null);
    if (tickets === undefined) return null;
    // One that does not get through is told the next time.
    void markSeen(api.session, null, tickets).catch(() => undefined);
    return tickets;
  }, []);
