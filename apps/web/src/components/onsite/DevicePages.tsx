"use client";

import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { DevicePicture } from "#src/components/onsite/DevicePicture.tsx";
import styles from "#src/components/onsite/onsite.module.css";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useCopy } from "#src/components/organizer/use-copy.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { deviceKindKey, devicePagePath, type DeviceKind } from "#src/lib/device.ts";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { nameInfo } from "#src/ui/name-info.ts";

const KINDS: readonly DeviceKind[] = ["station", "kiosk", "screen"];

type Page = Readonly<{
  kind: DeviceKind;
  name: string;
  /** The one rule a kiosk brings, behind its sign. */
  info: ReactNode;
  /** Its two buttons: open it here, copy its address for the other device. */
  links: ReactNode;
}>;

/**
 * The page each kind of device opens to be paired. It opens in a tab of its own and is loaded in full: the kiosk's camera
 * is only allowed by the headers its own page brings (ADR-245).
 */
function usePages(language: Language): readonly Page[] {
  const t = useTranslator(language);
  const copy = useCopy(language);
  return KINDS.map((kind) => {
    const name = t(deviceKindKey(kind));
    const path = devicePagePath(kind, language);
    const named = (action: string) => t("liveOps.rowAction", { action, name });
    return {
      kind,
      name,
      info: kind === "kiosk" ? nameInfo(infoTip(t, "devices.kioskTip"), name) : null,
      links: (
        <>
          <ButtonLink
            size="sm"
            href={path}
            target="_blank"
            rel="noopener"
            aria-label={named(t("readiness.open"))}
          >
            {t("readiness.open")}
          </ButtonLink>
          <Button
            size="sm"
            aria-label={named(t("surveyResults.share.copy"))}
            onClick={() => void copy(new URL(path, window.location.origin).href)}
          >
            {t("surveyResults.share.copy")}
          </Button>
        </>
      ),
    };
  });
}

/** The three pages a device can open: large while nothing is paired, a short list once there are devices to look after. */
export function DevicePages({ language, short }: Readonly<{ language: Language; short: boolean }>) {
  const t = useTranslator(language);
  const pages = usePages(language);
  return (
    <PagePart title={t("liveOps.devicePages")}>
      {short ? (
        <List>
          {pages.map(({ kind, name, info, links }) => (
            <ListRow
              key={kind}
              language={language}
              picture={<DevicePicture kind={kind} />}
              title={name}
              state={info}
              action={<div className={styles.rowLinks}>{links}</div>}
              tight
            />
          ))}
        </List>
      ) : (
        <ul className={styles.pages}>
          {pages.map(({ kind, name, info, links }) => (
            <li key={kind} className={styles.page}>
              <DevicePicture kind={kind} />
              <div className={styles.pageName}>
                <strong>{name}</strong>
                {info}
              </div>
              <div className={styles.pageLinks}>{links}</div>
            </li>
          ))}
        </ul>
      )}
    </PagePart>
  );
}
