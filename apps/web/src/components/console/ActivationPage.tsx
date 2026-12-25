"use client";

import {
  FEATURE_REQUEST_WAIT_HOURS,
  consoleFeatureRequestsSchema,
  joinList,
  type ConsoleFeatureRequest,
  type ConsoleFeatureRequests,
  type Language,
} from "@questify/shared";
import { useCallback, useMemo } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { Asked } from "#src/components/console/Days.tsx";
import { GrowingRows } from "#src/components/console/GrowingRows.tsx";
import { useRowsFocus } from "#src/components/console/use-rows-focus.ts";
import { actionId } from "#src/components/inbox/use-answered.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { addonName } from "#src/lib/activation.ts";
import { nameIn, readQueue, underLine, type QueueItem } from "#src/lib/console.ts";
import { dayOf } from "#src/lib/console-organizers.ts";
import { aheadText, isNear } from "#src/lib/console-today.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { useConsolePages, type RowsPage } from "#src/lib/use-console-pages.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useNow } from "#src/lib/use-now.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;

const REQUESTS_API = "/v1/admin/feature-requests";

const eventHref = (language: Language, id: string): string => `/${language}/console/events/${id}`;

/** An event its owner asked to open. Its page has the decision on top. */
function EventRow({
  language,
  item,
  now,
}: Speaks & Readonly<{ item: QueueItem; now: number | null }>) {
  const t = translatorFor(language);
  const { startsAt } = item;
  const near = now !== null && startsAt !== null && isNear(startsAt, now);
  return (
    <ListRow
      language={language}
      title={nameIn(item.name, language)}
      href={eventHref(language, item.eventId)}
      state={near ? <Badge tone="warning">{aheadText(startsAt, now, language)}</Badge> : undefined}
      quote={underLine(language, [
        item.organizer,
        startsAt === null
          ? null
          : t("console.readiness.starts", { date: dayOf(startsAt, language) }),
      ])}
      figure={<Asked language={language} at={item.requestedAt} />}
    />
  );
}

/** Events whose owners asked Questify to open them, the longest waiting first (FR-1021). */
function EventRequests({ language }: Speaks) {
  const t = translatorFor(language);
  const now = useNow();
  const read = useConsoleRead("/v1/admin/activation-requests", readQueue);
  return (
    <Answer language={language} read={read}>
      {(items) =>
        items.length === 0 ? (
          <StateView art="guide-sleep" title={t("console.queueEmpty")} />
        ) : (
          <List label={t("console.queue")}>
            {items.map((item) => (
              <EventRow key={item.eventId} language={language} item={item} now={now} />
            ))}
          </List>
        )
      }
    </Answer>
  );
}

type After = NonNullable<ConsoleFeatureRequests["next"]>;

const pathAfter = (after: After | null): string =>
  after === null ? REQUESTS_API : `${REQUESTS_API}?${new URLSearchParams(after).toString()}`;

function readRequests(body: unknown): RowsPage<ConsoleFeatureRequest, After> | undefined {
  const page = consoleFeatureRequestsSchema.safeParse(body).data;
  return page === undefined ? undefined : { rows: page.requests, next: page.next };
}

/** Add-ons that owners asked Questify for (T-711b, FR-1827): allowed at once, declined after one question. */
function AddonRequests({ language }: Speaks) {
  const t = translatorFor(language);
  const { say } = useToast();
  const { busy, send } = useChange(language, "");
  const { ask, dialog } = useConfirmation(language);
  const list = useConsolePages<ConsoleFeatureRequest, After>(pathAfter, readRequests);
  const { state, reload } = list;
  useRowsFocus(
    useMemo(() => (state.kind === "ready" ? state.value.map(({ id }) => id) : []), [state]),
  );
  const allow = useCallback(
    async ({ event, eventId, feature }: ConsoleFeatureRequest) => {
      const path = `/v1/admin/events/${eventId}/addons/${feature}`;
      if ((await send({ method: "PUT", path })) !== null) {
        say(t("hq.addon.allowed", { event: isolate(nameIn(event, language)) }));
        await reload();
      }
    },
    [language, reload, say, send, t],
  );
  const decline = ({ id, event }: ConsoleFeatureRequest) =>
    ask({
      title: t("hq.reject.title", { name: isolate(nameIn(event, language)) }),
      body: t("hq.addon.again", { hours: FEATURE_REQUEST_WAIT_HOURS }),
      confirmLabel: t("hq.reject"),
      tone: "danger",
      run: async () => {
        const path = `${REQUESTS_API}/${id}/decline`;
        if ((await send({ method: "POST", path, payload: {} })) !== null) {
          say(t("hq.addon.declined"));
          await reload();
        }
      },
    });
  return (
    <>
      <GrowingRows
        language={language}
        label={t("hq.queue.features")}
        list={list}
        empty={<StateView art="guide-sleep" title={t("console.featureRequests.empty")} />}
        row={(request) => (
          <ListRow
            key={request.id}
            language={language}
            title={nameIn(request.event, language)}
            href={eventHref(language, request.eventId)}
            state={<Badge tone="info">{addonName(request.feature, t)}</Badge>}
            quote={underLine(language, [request.organizer])}
            figure={<Asked language={language} at={request.requestedAt} />}
            action={
              <Button
                id={actionId(request.id)}
                disabled={busy}
                aria-label={t("liveOps.rowAction", {
                  action: t("console.featureRequests.allow"),
                  name: joinList(
                    [addonName(request.feature, t), nameIn(request.event, language)],
                    language,
                  ),
                })}
                onClick={() => void allow(request)}
              >
                {t("console.featureRequests.allow")}
              </Button>
            }
            menu={[
              {
                label: t("hq.reject"),
                icon: "close",
                danger: true,
                select: () => decline(request),
              },
            ]}
          />
        )}
      />
      {dialog}
    </>
  );
}

/** What organizers ask Questify for: events to open, and on its second tab add-ons to allow. */
export function ActivationPage({ language, addons }: Speaks & Readonly<{ addons: boolean }>) {
  const t = translatorFor(language);
  return (
    <Stack>
      <PageHeader title={t(addons ? "hq.queue.features" : "console.queue")} />
      {addons ? <AddonRequests language={language} /> : <EventRequests language={language} />}
    </Stack>
  );
}
