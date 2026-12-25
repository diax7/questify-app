import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinCodeForm } from "#src/components/public/JoinCodeForm.tsx";
import { OpenEventsLink } from "#src/components/public/OpenEvents.tsx";
import { translatorFor } from "#src/lib/language.ts";
import { closedPage } from "#src/lib/page-metadata.ts";
import { askedLanguage } from "#src/lib/session.ts";
import { AppShell } from "#src/ui/Shell.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** Its own name: what the page of the event would have said is not used once there is no such event. */
export const generateMetadata = async (): Promise<Metadata> =>
  closedPage(await askedLanguage(), "visit.noEvent");

/**
 * An unknown, draft or archived event's page (FR-103): the code stands in the field again, to put a typo right, and
 * whoever has no other one finds the events that are open.
 */
export default async function EventNotFound() {
  const language = await askedLanguage();
  return (
    <AppShell area="public" language={language}>
      <StateView
        size="page"
        art="guide-search"
        title={translatorFor(language)("visit.noEvent")}
        action={<JoinCodeForm language={language} />}
        second={
          <Suspense fallback={null}>
            <OpenEventsLink language={language} from="other" />
          </Suspense>
        }
      />
    </AppShell>
  );
}
