"use client";

import { joinList, toWesternDigits, type Language } from "@questify/shared";
import { useState } from "react";
import styles from "#src/components/console/console.module.css";
import { useCalls } from "#src/components/console/use-saving.ts";
import { Chips, Segments } from "#src/components/event/Choices.tsx";
import { NoteDialog } from "#src/components/organizer/NoteDialog.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { addonName, limitLine } from "#src/lib/activation.ts";
import { limitBodyOf, missingField, nameIn, type ConsoleEvent } from "#src/lib/console.ts";
import { callsFor, eventPath, lacksNumber, soldOf, type Sold } from "#src/lib/console-event.ts";
import { clockOf } from "#src/lib/console-organizers.ts";
import { isolate, translatorFor, type Translate } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { Field, Form, Input } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { SaveBar } from "#src/ui/SaveBar.tsx";
import { FactList, Section, Toolbar } from "#src/ui/Section.tsx";

const NOTE_MAX = 500;
const MODES = ["none", "soft", "hard"] as const;

/** What the page's event is, what Questify can sell with it, and what follows a decision. */
export type DecisionProps = Readonly<{
  language: Language;
  view: ConsoleEvent;
  /** The add-ons there are. */
  available: readonly string[];
  /** It was done: says so, and is through once the event is read again. */
  done: (says: string) => Promise<void>;
  /** Reads the event again after a refusal, which may be about what a colleague did, and says nothing. */
  refresh: () => Promise<void>;
}>;

/** What an event still needs before it can be activated, in words; anything else is told in the API's. */
const missing =
  (t: Translate) =>
  (body: unknown): string | undefined => {
    const field = missingField(body);
    return field === undefined ? undefined : t(`console.missing.${field}`);
  };

/** How many can play, and what the organizer bought with it. */
function Terms({
  language,
  available,
  draft,
  wrong,
  busy,
  change,
}: Readonly<{
  language: Language;
  available: readonly string[];
  draft: Sold;
  wrong: boolean;
  busy: boolean;
  change: (draft: Sold) => void;
}>) {
  const t = translatorFor(language);
  const { limit, addons } = draft;
  return (
    <>
      <Segments
        legend={t("console.limit")}
        options={MODES.map((mode) => ({ value: mode, label: t(`hq.limit.${mode}`) }))}
        value={limit.mode}
        disabled={busy}
        change={(mode) => change({ ...draft, limit: { ...limit, mode } })}
      />
      {limit.mode === "none" ? null : (
        <div className={styles.short}>
          <Field
            label={t("console.limitNumber")}
            info={infoTip(t, "hq.limit.warned")}
            error={wrong ? t("hq.limit.missing") : undefined}
          >
            <Input
              dir="ltr"
              inputMode="numeric"
              maxLength={9}
              value={limit.value}
              readOnly={busy}
              onChange={(typed) =>
                change({
                  ...draft,
                  limit: {
                    ...limit,
                    value: toWesternDigits(typed.target.value).replace(/\D/g, ""),
                  },
                })
              }
            />
          </Field>
        </div>
      )}
      {available.length === 0 ? null : (
        <Chips
          legend={t("hq.tab.addons")}
          options={available.map((value) => ({ value, label: addonName(value, t) }))}
          chosen={addons}
          disabled={busy}
          change={(feature, on) =>
            change({
              ...draft,
              addons: on ? [...addons, feature] : addons.filter((one) => one !== feature),
            })
          }
        />
      )}
    </>
  );
}

/** Sends the request back to the owner with a note they read. */
function RejectDialog({
  language,
  view,
  close,
  done,
  refresh,
}: Pick<DecisionProps, "language" | "view" | "refresh"> &
  Readonly<{ close: () => void; done: (says: string) => void }>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const reject = async (note: string) => {
    const path = `${eventPath(view.event.id)}/reject`;
    if ((await send({ method: "POST", path, payload: { note } })) === null) {
      await refresh();
    } else {
      done(t("hq.reject.done"));
    }
  };
  return (
    <NoteDialog
      language={language}
      title={t("hq.reject.title", { name: isolate(nameIn(view.event.name, language)) })}
      body={t("hq.reject.body")}
      label={t("console.note")}
      missing={t("hq.reject.missing")}
      max={NOTE_MAX}
      action={t("hq.reject")}
      danger
      busy={busy}
      cancel={close}
      send={(note) => void reject(note)}
    />
  );
}

/** A draft: activate it with a limit and add-ons, or send the owner's request back (FR-1021, FR-1402). */
function Activate({ language, view, available, done, refresh }: DecisionProps) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "", missing(t));
  const { ask, dialog } = useConfirmation(language);
  // Most events are sold with a number, so that choice stands ready; the add-ons the draft has stay.
  const [draft, setDraft] = useState<Sold>(() =>
    view.limit.mode === "none"
      ? { ...soldOf(view), limit: { mode: "hard", value: "" } }
      : soldOf(view),
  );
  const [wrong, setWrong] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const activate = async () => {
    const answer = await send({
      method: "POST",
      path: `${eventPath(view.event.id)}/activate`,
      payload: { limit: limitBodyOf(draft.limit), addons: draft.addons },
    });
    if (answer === null) {
      await refresh();
    } else {
      await done(t("console.activated"));
    }
  };
  const chosen = { mode: draft.limit.mode, value: Number(draft.limit.value) };
  const limit = limitLine({ ...view, limit: chosen });
  return (
    <Form
      noValidate
      onSubmit={(sent) => {
        sent.preventDefault();
        if (lacksNumber(draft)) {
          setWrong(true);
          focusFirst(sent.currentTarget);
          return;
        }
        ask({
          title: t("hq.activate.title", { name: nameIn(view.event.name, language) }),
          body: t("hq.activate.body"),
          facts: (
            <FactList label={t("activation.title")}>
              <dt>{t("console.limit")}</dt>
              <dd>{t(limit.key, limit.params)}</dd>
              <dt>{t("hq.tab.addons")}</dt>
              <dd>
                {draft.addons.length === 0
                  ? t("activation.noAddons")
                  : draft.addons.map((one) => addonName(one, t)).join(" · ")}
              </dd>
            </FactList>
          ),
          confirmLabel: t("console.activate"),
          run: activate,
        });
      }}
    >
      <Terms
        language={language}
        available={available}
        draft={draft}
        wrong={wrong}
        busy={busy}
        change={(next) => {
          setDraft(next);
          setWrong(false);
        }}
      />
      <Toolbar>
        <Button type="submit" variant="primary" disabled={busy} aria-busy={busy}>
          {t("console.activate")}
        </Button>
        {view.state === "requested" ? (
          <Button disabled={busy} onClick={() => setRejecting(true)}>
            {t("hq.reject")}
          </Button>
        ) : null}
      </Toolbar>
      {dialog}
      {rejecting ? (
        <RejectDialog
          language={language}
          view={view}
          close={() => setRejecting(false)}
          refresh={refresh}
          done={(says) => {
            setRejecting(false);
            void done(says);
          }}
        />
      ) : null}
    </Form>
  );
}

/**
 * An activated event: its limit and add-ons, saved together (FR-1729). Taking an add-on away asks first, by name. What was
 * refused stays unsaved.
 */
function Activated({ language, view, available, done, refresh }: DecisionProps) {
  const t = translatorFor(language);
  const { busy, run } = useCalls(language, missing(t));
  const { ask, dialog } = useConfirmation(language);
  const [draft, setDraft] = useState<Sold>(soldOf(view));
  const [wrong, setWrong] = useState(false);
  const changes = callsFor(view, draft);
  const removed = view.addons.filter((one) => !draft.addons.includes(one));
  // The limit goes first, and nothing after a refusal: the page shows then what was taken.
  const save = () => run(changes, ({ all }) => (all ? done(t("studio.toast.saved")) : refresh()));
  const send = (form: HTMLFormElement) => {
    if (lacksNumber(draft)) {
      setWrong(true);
      focusFirst(form);
      return;
    }
    if (removed.length === 0) {
      void save();
      return;
    }
    ask({
      title: t("hq.addon.remove.title", {
        addons: joinList(
          removed.map((one) => addonName(one, t)),
          language,
        ),
        name: isolate(nameIn(view.event.name, language)),
      }),
      body: t("hq.addon.remove.body"),
      confirmLabel: t("console.wordLists.remove"),
      tone: "danger",
      run: save,
    });
  };
  return (
    <Form
      noValidate
      onSubmit={(sent) => {
        sent.preventDefault();
        send(sent.currentTarget);
      }}
    >
      <Terms
        language={language}
        available={available}
        draft={draft}
        wrong={wrong}
        busy={busy}
        change={(next) => {
          setDraft(next);
          setWrong(false);
        }}
      />
      <SaveBar
        language={language}
        unsaved={changes.length > 0}
        saving={busy}
        discard={() => {
          setDraft(soldOf(view));
          setWrong(false);
        }}
      />
      {dialog}
    </Form>
  );
}

/**
 * What Questify decided about an event, and the form that decides it (T-210): the limit on players and the add-ons.
 * Nothing is charged here (FR-1020).
 */
export function EventDecision(props: DecisionProps) {
  const { language, view } = props;
  const t = translatorFor(language);
  return (
    <Section title={t("activation.title")} look="sub" info={infoTip(t, "activation.priceNote")}>
      <Facts
        facts={[
          view.state === "requested" && view.requestedAt !== null
            ? t("console.requestedAt", { date: clockOf(view.requestedAt, language) })
            : null,
          view.state === "rejected" ? t("readiness.line.activation.rejected") : null,
          view.state === "rejected" && view.note !== null
            ? t("flags.note", { note: isolate(view.note) })
            : null,
        ]}
      />
      {view.state === "activated" ? <Activated {...props} /> : <Activate {...props} />}
    </Section>
  );
}
