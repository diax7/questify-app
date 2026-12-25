/** Home as the server sends it (`GET /v1/events/{id}/home`), with nothing special about it but what can be spent. */
export const aHome = (balance: number, fields: object = {}) => ({
  event: {
    id: "event-1",
    name: { ar: null, en: "Fair" },
    venue: { ar: null, en: null },
    startsAt: null,
    endsAt: null,
    timezone: "Asia/Riyadh",
    statusNow: "live",
  },
  standing: { status: "active", score: balance, balance, questsDone: 1, questsTotal: 2 },
  upNext: null,
  rankingOn: false,
  ...fields,
});
