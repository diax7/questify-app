"use client";

import { formatNumber, type Language, type ReviewDemoView } from "@questify/shared";
import { useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/demo.module.css";
import { PhoneDialog, PrepareDialog } from "#src/components/console/DemoDialogs.tsx";
import { Part, Split } from "#src/components/console/Parts.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useCopy } from "#src/components/organizer/use-copy.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { nameIn } from "#src/lib/console.ts";
import { clockOf } from "#src/lib/console-organizers.ts";
import {
  CHECKLIST_GROUPS,
  REVIEW_DEMO_API,
  REVIEW_DEMO_CLOSE_API,
  itemKeyOf,
  readReviewDemo,
} from "#src/lib/console-review-demo.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge, Notice, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { FactList, Section, Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { TextLink } from "#src/ui/Text.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type Demo = Extract<ReviewDemoView, { exists: true }>;
type Act = "phone" | "prepare";

/** The reviewer's new code. It is nowhere to be read again, so it stays until somebody leaves the page. */
function NewCode({ language, code }: Speaks & Readonly<{ code: string }>) {
  const t = translatorFor(language);
  const copy = useCopy(language);
  return (
    <Notice tone="warning" as="div" role="alert">
      <div className={styles.code}>
        <span>{t("console.reviewDemo.code")}</span>
        <strong dir="ltr">{code}</strong>
        <Button onClick={() => void copy(code)}>{t("console.reviewDemo.copy")}</Button>
      </div>
      <p>{t("console.reviewDemo.codeOnce")}</p>
    </Notice>
  );
}

/** The event, the reviewer's account and the window, as they stand now. */
function DemoFacts({ language, demo }: Speaks & Readonly<{ demo: Demo }>) {
  const t = translatorFor(language);
  const { reviewer } = demo;
  const signedIn = reviewer?.lastSignInAt ?? null;
  return (
    <>
      <Section title={t("console.reviewDemo.event")} look="sub">
        <FactList label={t("console.reviewDemo.event")}>
          <dt>{t("console.player.ledger.event")}</dt>
          <dd>
            <TextLink href={`/${language}/console/events/${demo.eventId}`}>
              <bdi>{nameIn(demo.eventName, language)}</bdi>
            </TextLink>
          </dd>
          <dt>{t("events.join.code")}</dt>
          <dd>
            <bdi dir="ltr">{demo.joinCode}</bdi>
          </dd>
          <dt>{t("hq.demo.ends")}</dt>
          <dd>{clockOf(demo.endsAt, language)}</dd>
          <dt>{t("hq.demo.fictional")}</dt>
          <dd>{formatNumber(demo.fictionalPlayers, language)}</dd>
        </FactList>
      </Section>
      <Section title={t("console.reviewDemo.reviewer")} look="sub">
        <FactList label={t("console.reviewDemo.reviewer")}>
          <dt>{t("console.reviewDemo.phone")}</dt>
          <dd>
            <bdi dir="ltr">{demo.contact}</bdi>
          </dd>
          <dt>{t("console.reviewDemo.reviewer")}</dt>
          <dd>
            {reviewer === null ? (
              t("console.reviewDemo.noReviewer")
            ) : (
              <bdi dir="ltr">@{reviewer.username}</bdi>
            )}
          </dd>
          <dt>{t("hq.demo.signedIn")}</dt>
          <dd>
            {signedIn === null
              ? t("console.reviewDemo.neverSignedIn")
              : clockOf(signedIn, language)}
          </dd>
        </FactList>
      </Section>
    </>
  );
}

/** What a reviewer can find in the demo event (ADR-568): ready, or missing. */
function Checklist({ language, demo }: Speaks & Readonly<{ demo: Demo }>) {
  const t = translatorFor(language);
  return CHECKLIST_GROUPS.map(({ kind, title }) => {
    const items = demo.checklist.filter((item) => item.kind === kind);
    const missing = items.filter(({ present }) => !present).length;
    return (
      <Part
        key={kind}
        title={t(title)}
        state={
          missing === 0 ? (
            <Badge tone="success">{t("console.reviewDemo.present")}</Badge>
          ) : (
            <Badge tone="warning">
              {t("hq.demo.missing", { count: formatNumber(missing, language) })}
            </Badge>
          )
        }
      >
        <ul className={styles.items}>
          {items.map((item) => {
            const key = itemKeyOf(item);
            return (
              <li key={item.key} data-ready={item.present ? "" : undefined}>
                <Icon name={item.present ? "check" : "close"} />
                {key === undefined ? item.key : t(key)}
                {item.present ? null : (
                  <ScreenReaderOnly> {t("console.reviewDemo.missing")}</ScreenReaderOnly>
                )}
              </li>
            );
          })}
        </ul>
      </Part>
    );
  });
}

/** Its name, whether a reviewer can get in now, and the next round of review; what ends one stands in the menu. */
function Header({
  language,
  demo,
  open,
  closeWindow,
}: Speaks &
  Readonly<{ demo: ReviewDemoView | null; open: (act: Act) => void; closeWindow: () => void }>) {
  const t = translatorFor(language);
  const title = t("console.reviewDemo.title");
  if (demo === null || !demo.exists) {
    return <PageHeader title={title} />;
  }
  const { windowUntil: until, preparedFor: version } = demo;
  return (
    <PageHeader
      title={title}
      state={
        until === null ? (
          <Badge>{t("console.reviewDemo.windowClosed")}</Badge>
        ) : (
          <Badge tone="success">{t("studio.list.open")}</Badge>
        )
      }
      meta={
        until === null ? undefined : (
          <Facts
            facts={[
              t("hq.demo.until", { time: clockOf(until, language) }),
              version === null
                ? null
                : t("hq.fact", { name: t("console.reviewDemo.version"), value: version }),
            ]}
          />
        )
      }
      primary={
        <Button variant="primary" onClick={() => open("prepare")}>
          {t("console.reviewDemo.prepare")}
        </Button>
      }
      menu={
        <RowMenu
          language={language}
          title={title}
          items={[
            {
              label: t("console.reviewDemo.changeNumber"),
              icon: "phone",
              select: () => open("phone"),
            },
            until !== null && {
              label: t("console.reviewDemo.close"),
              icon: "lock",
              danger: true,
              select: closeWindow,
            },
          ]}
        />
      }
    />
  );
}

/**
 * The event that Apple's and Google's reviewers play (T-710, FR-1406, FR-1407, FR-1736): whether they can get in, what they
 * find there, and the next round with its new code. The database writes down every change.
 */
export function DemoPage({ language }: Speaks) {
  const t = translatorFor(language);
  const read = useConsoleRead(REVIEW_DEMO_API, readReviewDemo);
  const { say } = useToast();
  const { change } = useChange(language, "");
  const { ask, dialog } = useConfirmation(language);
  const [act, setAct] = useState<Act | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const demo = read.state.kind === "ready" ? read.state.value : null;
  const close = () => setAct(null);
  const done = (says: string) => {
    close();
    say(says);
    void read.reload();
  };
  const closeWindow = () =>
    ask({
      title: t("hq.demo.close.title"),
      body: t("hq.demo.close.body"),
      confirmLabel: t("console.reviewDemo.close"),
      tone: "danger",
      run: async () => {
        const call = { method: "POST", path: REVIEW_DEMO_CLOSE_API, payload: {} } as const;
        if ((await change(call, t("console.reviewDemo.closed"))) !== null) {
          setCode(null);
          await read.reload();
        }
      },
    });
  return (
    <Stack>
      <Header language={language} demo={demo} open={setAct} closeWindow={closeWindow} />
      {code === null ? null : <NewCode language={language} code={code} />}
      <Answer language={language} read={read}>
        {(shown) =>
          shown.exists ? (
            <Split side={<DemoFacts language={language} demo={shown} />}>
              <Checklist language={language} demo={shown} />
            </Split>
          ) : (
            <StateView
              art="phone"
              title={t("hq.demo.none")}
              action={
                <Button variant="primary" onClick={() => setAct("phone")}>
                  {t("console.reviewDemo.create")}
                </Button>
              }
            />
          )
        }
      </Answer>
      {act === "phone" ? (
        <PhoneDialog
          language={language}
          exists={demo?.exists === true}
          cancel={close}
          done={() => {
            setCode(null);
            done(
              t(
                demo?.exists === true
                  ? "console.reviewDemo.numberChanged"
                  : "console.reviewDemo.created",
              ),
            );
          }}
        />
      ) : null}
      {act === "prepare" ? (
        <PrepareDialog
          language={language}
          cancel={() => {
            close();
            // A press whose answer was dropped may have opened a new window all the same.
            void read.refresh();
          }}
          done={(made) => {
            setCode(made);
            done(t("console.reviewDemo.prepared"));
          }}
        />
      ) : null}
      {dialog}
    </Stack>
  );
}
