"use client";

import { toWesternDigits, type Language } from "@questify/shared";
import { useState, type FormEvent } from "react";
import { Said } from "#src/components/public/LinkStates.tsx";
import { WaitButton } from "#src/components/public/WaitButton.tsx";
import styles from "#src/components/public/deletion.module.css";
import {
  challengeTokenOf,
  pendingOf,
  textIn,
  verifyAnswerOf,
  type PendingPrize,
} from "#src/lib/deletion.ts";
import { translatorFor } from "#src/lib/language.ts";
import { postJson } from "#src/lib/post-json.ts";
import { waitIn, withoutWait } from "#src/lib/retry-after.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useFocusNew } from "#src/lib/use-focus-new.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Muted } from "#src/ui/Feedback.tsx";
import { Checkbox, Field, FieldGroup, Form, Input, Radio } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Icon } from "#src/ui/Icon.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { BulletList, Card, SubHeading } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Step =
  | Readonly<{ step: "contact" }>
  | Readonly<{ step: "code"; challengeToken: string }>
  | Readonly<{ step: "confirm"; deletionToken: string; pending: readonly PendingPrize[] }>
  | Readonly<{ step: "done" }>;

type StepProps<S extends Step["step"]> = Readonly<{
  language: Language;
  state: Extract<Step, { step: S }>;
  busy: boolean;
  /** What the server said about this step's field; it stands under it. */
  wrong: string | null;
  /** The seconds the server asked to wait before the next try. */
  wait: number | null;
  submit: (path: string, payload: object) => Promise<void>;
}>;

function ContactStep({ language, busy, wrong, wait, submit }: StepProps<"contact">) {
  const t = translatorFor(language);
  const [channel, setChannel] = useState<"phone" | "email">("phone");
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("value") ?? "").trim();
    void submit("/v1/deletion/code", { channel, value: toWesternDigits(value), lang: language });
  };
  return (
    <Form onSubmit={send}>
      <div className={styles.channels}>
        {(["phone", "email"] as const).map((option) => (
          <Radio
            key={option}
            name="channel"
            checked={channel === option}
            onChange={() => setChannel(option)}
            disabled={busy}
            label={t(option === "phone" ? "signIn.phone" : "signIn.email")}
          />
        ))}
      </div>
      <Field label={t(channel === "phone" ? "signIn.phone" : "signIn.email")} error={wrong}>
        <Input
          name="value"
          type={channel === "phone" ? "tel" : "email"}
          dir="ltr"
          autoComplete={channel === "phone" ? "tel" : "email"}
          required
          readOnly={busy}
        />
      </Field>
      <WaitButton language={language} variant="primary" wait={wait} busy={busy}>
        {t("deletion.sendCode")}
      </WaitButton>
    </Form>
  );
}

function CodeStep({ language, state, busy, wrong, wait, submit }: StepProps<"code">) {
  const t = translatorFor(language);
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
    void submit("/v1/deletion/verify", {
      challengeToken: state.challengeToken,
      code: toWesternDigits(code),
    });
  };
  return (
    <Form onSubmit={send}>
      <Field
        label={t("signIn.code")}
        help={<Said>{t("deletion.codeSentMaybe")}</Said>}
        error={wrong}
      >
        <Input
          code
          name="code"
          inputMode="numeric"
          dir="ltr"
          autoComplete="one-time-code"
          maxLength={6}
          required
          readOnly={busy}
        />
      </Field>
      <WaitButton language={language} variant="primary" wait={wait} busy={busy}>
        {t("signIn.verify")}
      </WaitButton>
    </Form>
  );
}

/** The box that gives up the prizes still waiting, and the way to it: its ring shows after a touch as well. */
const FORFEIT = "deletion-forfeit";
const showForfeit = () => document.getElementById(FORFEIT)?.focus({ focusVisible: true });

function ConfirmStep({ language, state, busy, wait, submit }: StepProps<"confirm">) {
  const t = translatorFor(language);
  const [forfeit, setForfeit] = useState(false);
  const prizes = state.pending.length > 0;
  // A prize won since the last step comes first: the refusal that names it leads to its box.
  useFocusNew(prizes ? "prizes" : "none", `#${FORFEIT}`);
  return (
    <FieldGroup>
      {prizes ? (
        <Card as="section" aria-labelledby="pending-title">
          <SubHeading as="h2" id="pending-title">
            {t("deletion.pendingTitle")}
          </SubHeading>
          <BulletList>
            {state.pending.map((prize) => (
              <li key={prize.redemptionId} dir="auto">
                {`${textIn(prize.item, language)} · ${textIn(prize.event, language)}`}
                {prize.rankPrize ? ` · ${t("deletion.rankPrize")}` : ""}
              </li>
            ))}
          </BulletList>
          <Muted>{t("deletion.pendingBody")}</Muted>
          <Checkbox
            id={FORFEIT}
            checked={forfeit}
            onChange={(ticked) => setForfeit(ticked.target.checked)}
            disabled={busy}
            label={t("deletion.forfeit")}
          />
        </Card>
      ) : null}
      <SubHeading as="h2" id="deletion-confirm" tabIndex={-1}>
        {t("deletion.confirmTitle")}
      </SubHeading>
      <WaitButton
        language={language}
        variant="danger"
        wait={wait}
        busy={busy}
        closed={prizes && !forfeit ? showForfeit : undefined}
        onClick={() =>
          void submit("/v1/deletion/confirm", { deletionToken: state.deletionToken, forfeit })
        }
      >
        {t("deletion.confirm")}
      </WaitButton>
    </FieldGroup>
  );
}

/** The next step after a successful answer to a step's request. */
function nextStep(state: Step, body: unknown): Step {
  if (state.step === "contact") {
    return { step: "code", challengeToken: challengeTokenOf(body) };
  }
  if (state.step === "code") {
    return { step: "confirm", ...verifyAnswerOf(body) };
  }
  return { step: "done" };
}

/** The step a refusal leads to: back to the start when the code ran out, or the same with the prizes that still wait. */
function stepAfterRefusal(state: Step, code: string | undefined, body: unknown): Step {
  if (code === "deletion_expired") {
    return { step: "contact" };
  }
  if (code === "handover_pending" && state.step === "confirm") {
    const { details } = body as { details?: { pending?: unknown } };
    return { ...state, pending: pendingOf(details?.pending) };
  }
  return state;
}

/** Refusals about what was typed: they stand under the field. Any other is said once at the page's edge. */
const ABOUT_THE_FIELD = new Set(["invalid_request", "phone_not_supported", "invalid_code"]);

/** What takes the focus when a step begins, because the button that led to it is gone. */
const FIRST: Readonly<Record<Step["step"], string>> = {
  contact: '#main input[name="value"]',
  code: '#main input[name="code"]',
  confirm: "#deletion-confirm",
  done: "#main h1",
};

/** The step the person is at, and how each request moves it on or says what is wrong. */
function useDeletion(language: Language) {
  const t = translatorFor(language);
  const toast = useToast();
  const [state, setState] = useState<Step>({ step: "contact" });
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [wait, setWait] = useState<number | null>(null);
  useFocusNew(state.step, FIRST[state.step]);
  const submit = async (path: string, payload: object): Promise<void> => {
    setBusy(true);
    setWrong(null);
    const result = await postJson(path, payload);
    setBusy(false);
    setWait(result.ok ? null : waitIn(result.body));
    if (result.ok) {
      setState(nextStep(state, result.body));
      return;
    }
    const code = errorCodeOf(result.body);
    const { text } = describeProblem(withoutWait(result.body), language, t);
    if (code !== undefined && ABOUT_THE_FIELD.has(code)) {
      setWrong(text);
      focusFirst();
      return;
    }
    setState(stepAfterRefusal(state, code, result.body));
    toast.failed(text);
  };
  return { state, busy, wrong, wait, submit };
}

/** What goes and what stays, in sight before the first button: both app stores ask for it. */
function Consequences({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  return (
    <div className={styles.facts}>
      {(["removed", "kept"] as const).map((what) => (
        <section key={what} className={styles.fact} aria-labelledby={`deletion-${what}`}>
          <Icon name={what === "removed" ? "trash" : "lock"} />
          <h2 id={`deletion-${what}`}>{t(`deletion.${what}Title`)}</h2>
          <p>{t(`deletion.${what}`)}</p>
        </section>
      ))}
    </div>
  );
}

/**
 * The account deletion page (FR-127, store gates §2.5 and 5.1.1(v)): works without the app. The contact, a code sent
 * to it (the page never says whether an account uses it), the prizes still waiting, then the deletion. That it is for
 * good is asked where it is done, not said before.
 */
export function DeleteAccountForm({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const { state, ...rest } = useDeletion(language);
  if (state.step === "done") {
    return (
      <StateView
        size="page"
        art="check"
        tab={t("visit.deleteTitle")}
        title={t("deletion.done")}
        said="status"
        action={
          <ButtonLink variant="primary" href={`/${language}`}>
            {t("visit.home")}
          </ButtonLink>
        }
      />
    );
  }
  const props = { language, ...rest };
  return (
    <>
      <PageHeader title={t("visit.deleteTitle")} />
      <Consequences language={language} />
      <Card>
        {state.step === "contact" ? <ContactStep {...props} state={state} /> : null}
        {state.step === "code" ? <CodeStep {...props} state={state} /> : null}
        {state.step === "confirm" ? <ConfirmStep {...props} state={state} /> : null}
      </Card>
    </>
  );
}
