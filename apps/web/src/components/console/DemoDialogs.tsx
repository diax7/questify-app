"use client";

import {
  REVIEW_VERSION_MAX,
  REVIEW_WINDOW_DAYS,
  formatNumber,
  type Language,
} from "@questify/shared";
import { useState } from "react";
import { ActionDialog } from "#src/components/console/ActionDialog.tsx";
import { useOnce } from "#src/components/console/use-once.ts";
import { useRefused } from "#src/components/console/use-refused.ts";
import { useSaving } from "#src/components/console/use-saving.ts";
import {
  REVIEW_DEMO_API,
  REVIEW_DEMO_CONTACT_API,
  REVIEW_DEMO_PREPARE_API,
  daysOf,
  readPrepared,
  versionOf,
} from "#src/lib/console-review-demo.ts";
import { translatorFor } from "#src/lib/language.ts";
import { Field, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { useToast } from "#src/ui/Toast.tsx";

type Opened = Readonly<{ language: Language; cancel: () => void }>;

/** The number the reviewer signs in with: it makes the demo, and a new one closes the window that is open. */
export function PhoneDialog({
  language,
  exists,
  cancel,
  done,
}: Opened & Readonly<{ exists: boolean; done: () => void }>) {
  const t = translatorFor(language);
  const [phone, setPhone] = useState("");
  const [empty, setEmpty] = useState(false);
  const { refused, own, forget } = useRefused(language, ["invalid_review_demo", "contact_held"], {
    invalid_review_demo: t("hq.demo.phone"),
  });
  const { busy, save } = useSaving(language, done, own);
  const word = t(exists ? "console.reviewDemo.changeNumber" : "console.reviewDemo.create");
  return (
    <ActionDialog
      language={language}
      title={word}
      body={exists ? t("hq.demo.change") : undefined}
      action={word}
      danger={exists}
      busy={busy}
      cancel={cancel}
      send={async (form) => {
        const typed = phone.trim();
        setEmpty(typed === "");
        const call = exists
          ? ({ method: "PUT", path: REVIEW_DEMO_CONTACT_API, payload: { phone: typed } } as const)
          : ({ method: "POST", path: REVIEW_DEMO_API, payload: { phone: typed } } as const);
        if (typed === "" || (await save([call])) === 0) {
          focusFirst(form);
        }
      }}
    >
      <Field
        label={t("console.reviewDemo.phone")}
        error={empty ? t("hq.demo.phone") : (refused ?? undefined)}
      >
        <Input
          type="tel"
          dir="ltr"
          autoComplete="off"
          maxLength={32}
          value={phone}
          readOnly={busy}
          onChange={(typed) => {
            setPhone(typed.target.value);
            setEmpty(false);
            forget();
          }}
        />
      </Field>
    </ActionDialog>
  );
}

/**
 * A new round of review: which version, and for how many days. What it answers holds the reviewer's new code, which nobody
 * can be told twice: a press after a dropped answer makes the next one, so it is sent without a request key.
 */
export function PrepareDialog({
  language,
  cancel,
  done,
}: Opened & Readonly<{ done: (code: string) => void }>) {
  const t = translatorFor(language);
  const { failed } = useToast();
  const [version, setVersion] = useState("");
  const [days, setDays] = useState(String(REVIEW_WINDOW_DAYS.default));
  const [tried, setTried] = useState(false);
  const { busy, send } = useOnce(language);
  const prepare = async (payload: object) => {
    const answer = await send(REVIEW_DEMO_PREPARE_API, payload);
    const prepared = answer === null ? undefined : readPrepared(answer.body);
    if (prepared !== undefined) {
      done(prepared.code);
    } else if (answer !== null) {
      failed();
      cancel();
    }
  };
  const body = { version: versionOf(version), days: daysOf(days) };
  const range = {
    min: formatNumber(REVIEW_WINDOW_DAYS.min, language),
    max: formatNumber(REVIEW_WINDOW_DAYS.max, language),
  };
  return (
    <ActionDialog
      language={language}
      title={t("hq.demo.prepare.title")}
      body={t("hq.demo.prepare.body")}
      action={t("console.reviewDemo.prepare")}
      busy={busy}
      cancel={cancel}
      send={(form) => {
        setTried(true);
        if (body.version === undefined || body.days === undefined) {
          focusFirst(form);
        } else {
          void prepare(body);
        }
      }}
    >
      <Field
        label={t("console.reviewDemo.version")}
        error={tried && body.version === undefined ? t("hq.demo.version") : undefined}
      >
        <Input
          dir="ltr"
          autoComplete="off"
          maxLength={REVIEW_VERSION_MAX}
          value={version}
          readOnly={busy}
          onChange={({ target }) => setVersion(target.value)}
        />
      </Field>
      <Field
        label={t("hq.demo.days", range)}
        error={tried && body.days === undefined ? t("hq.settings.range", range) : undefined}
      >
        <Input
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          maxLength={2}
          value={days}
          readOnly={busy}
          onChange={({ target }) => setDays(target.value)}
        />
      </Field>
    </ActionDialog>
  );
}
