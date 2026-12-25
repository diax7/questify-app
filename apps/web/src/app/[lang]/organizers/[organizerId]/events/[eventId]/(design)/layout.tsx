import type { ReactNode } from "react";
import { DesignBench } from "#src/components/design/DesignBench.tsx";
import { DesignCenter } from "#src/components/design/DesignDraft.tsx";
import { organizerPage } from "#src/lib/organizer-page.ts";

type Props = Readonly<{
  children: ReactNode;
  params: Promise<{ lang: string; organizerId: string; eventId: string }>;
}>;

/**
 * What the Design pages share: one draft, one live phone and one Save. A layout stays while its pages change, so the phone
 * never starts again between them and nothing typed is lost on the way.
 */
export default async function DesignLayout({ children, params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const page = await organizerPage(lang, organizerId);
  return page.kind === "member" ? (
    <DesignCenter language={page.language} organizerId={organizerId} eventId={eventId}>
      <DesignBench>{children}</DesignBench>
    </DesignCenter>
  ) : (
    children
  );
}
