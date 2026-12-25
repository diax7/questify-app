"use client";

import {
  SETUP_STEP_COUNT,
  type EventLayers,
  type MessageKey,
  type SetupStep,
} from "@questify/shared";
import type { ReactNode } from "react";
import { AddOnRow } from "#src/components/event/AddOnRow.tsx";
import { DetailsForm } from "#src/components/event/DetailsForm.tsx";
import { LookOf } from "#src/components/event/EventLook.tsx";
import { SwitchBoard, featureRows } from "#src/components/event/FeatureRows.tsx";
import { Fold } from "#src/components/event/Fold.tsx";
import { JoinStep as Joining } from "#src/components/joining/JoiningPage.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi, eventPages } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { CheckLine } from "#src/components/overview/Checklist.tsx";
import { StepButton, type Own } from "#src/components/overview/EventHead.tsx";
import { LaunchBoard, Refused, useLaunch } from "#src/components/overview/LaunchBoard.tsx";
import { PushDefaultsPanel } from "#src/components/PushDefaultsPanel.tsx";
import { StepList, type StepFlow } from "#src/components/setup/StepList.tsx";
import { TemplateStart } from "#src/components/TemplateStart.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { FeatureName } from "#src/lib/event-features.ts";
import { addOnRow, addOnRows, readEventLayers } from "#src/lib/event-layers.ts";
import type { Translate } from "#src/lib/language.ts";
import { FACE, isActivation } from "#src/lib/overview.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import type { IconName } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { nameInfo } from "#src/ui/name-info.ts";

/** What every step needs: the event and who looks at it, the interview's own words, and the list of steps. */
export type StepProps = Own & Readonly<{ t: Translate; flow: StepFlow }>;

/** The pages where the rest of a step is set up, under the name and the sign they have in the event's menu. */
const PAGES = {
  quests: { icon: "compass", title: "quests.title" },
  rewards: { icon: "gift", title: "rewards.title" },
  prizes: { icon: "trophy", title: "prizes.link" },
  sponsors: { icon: "sponsor", title: "sponsors.page.title" },
  operators: { icon: "tools", title: "operators.link" },
  layout: { icon: "layout", title: "design.layout" },
  preview: { icon: "eye", title: "preview.title" },
  announcements: { icon: "megaphone", title: "announcements.page.title" },
} as const satisfies Readonly<Record<string, Readonly<{ icon: IconName; title: MessageKey }>>>;

/** The way to one of those pages. Its button shows that the row opens: one beside it that opens nothing looks the same. */
function Door({ info, page }: Pick<StepProps, "info"> & Readonly<{ page: keyof typeof PAGES }>) {
  const { language } = info;
  const t = useTranslator(language);
  const { icon, title } = PAGES[page];
  const name = t(title);
  const path = `/${page}`;
  return (
    <ListRow
      tight
      language={language}
      icon={icon}
      title={name}
      href={`${eventPages(info)}${path}`}
      action={<StepButton info={info} step={{ says: "setup.open", path }} size="sm" name={name} />}
    />
  );
}

/** What can be chosen in a step, in one list, once the event's features are read: a choice is saved as it is made. */
function Choices({
  info,
  t,
  children,
}: Pick<StepProps, "info" | "t"> & Readonly<{ children: (layers: EventLayers) => ReactNode }>) {
  const { language, owner } = info;
  const api = eventApi(info);
  const features = useEventRead(`${api}/features`, readEventLayers, api);
  return (
    <Awaited language={language} read={features}>
      {features.state.kind === "ready" ? (
        <SwitchBoard language={language}>
          {owner ? null : (
            <p>
              <Badge>{t("studio.state.ownerOnly")}</Badge>
            </p>
          )}
          <List label={t("studio.menu.features")}>{children(features.state.value)}</List>
        </SwitchBoard>
      ) : null}
    </Awaited>
  );
}

function BasicsStep({ info, facts }: StepProps) {
  return (
    <>
      {facts.statusNow === "draft" ? <TemplateStart {...info} /> : null}
      <DetailsForm />
    </>
  );
}

function JoinStep({ info: { language, organizerId, eventId } }: StepProps) {
  return <Joining language={language} organizerId={organizerId} eventId={eventId} />;
}

const QUESTS: readonly FeatureName[] = [
  "shareQuests",
  "meetSomeone",
  "miniGames",
  "polls",
  "flashQuests",
  "boosts",
  "community",
  "questRatings",
];

function QuestsStep({ info, t }: StepProps) {
  return (
    <Choices info={info} t={t}>
      {(layers) => (
        <>
          {featureRows(info, layers, QUESTS, ["/quests"])}
          <ListRow
            tight
            language={info.language}
            icon="phone"
            title={t("wizard.quests.nfc")}
            state={nameInfo(infoTip(t, "wizard.quests.nfcHint"), t("wizard.quests.nfc"))}
          />
          <Door info={info} page="quests" />
        </>
      )}
    </Choices>
  );
}

function RewardsStep({ info, t }: StepProps) {
  return (
    <Choices info={info} t={t}>
      {(layers) => (
        <>
          {featureRows(info, layers, ["shop"], ["/rewards"])}
          <Door info={info} page="rewards" />
          <Door info={info} page="prizes" />
        </>
      )}
    </Choices>
  );
}

function SponsorsStep({ info }: StepProps) {
  return (
    <List>
      <Door info={info} page="sponsors" />
    </List>
  );
}

function ScreensStep({ info, t }: StepProps) {
  return (
    <Choices info={info} t={t}>
      {(layers) => {
        const screen = addOnRow(layers, "bigScreen");
        return (
          <>
            {screen === undefined ? null : <AddOnRow info={info} row={screen} words={t} />}
            {featureRows(info, layers, ["helpDesk"])}
            <Door info={info} page="operators" />
          </>
        );
      }}
    </Choices>
  );
}

const IN_THE_APP: readonly FeatureName[] = ["ranking", "rankingToday", "agenda", "maps"];

function LookStep({ info, t }: StepProps) {
  return (
    <>
      <LookOf info={info} />
      <Choices info={info} t={t}>
        {(layers) => (
          <>
            {featureRows(info, layers, IN_THE_APP)}
            <Door info={info} page="layout" />
            <Door info={info} page="preview" />
          </>
        )}
      </Choices>
    </>
  );
}

function MessagesStep({ info }: StepProps) {
  return (
    <>
      <PushDefaultsPanel language={info.language} path={`${eventApi(info)}/push-defaults`} />
      <List>
        <Door info={info} page="announcements" />
      </List>
    </>
  );
}

/** Asking Questify to open the event: the same line as on the event's checklist (FR-1019, FR-1020). */
function Activation({ info }: Pick<StepProps, "info">) {
  const { read, standing, here, checklist } = useLaunch(info);
  const row =
    checklist === null
      ? undefined
      : [...checklist.needed, ...checklist.check, ...checklist.ready].find(isActivation);
  return (
    <Awaited language={info.language} read={read}>
      <Refused language={info.language} standing={standing} />
      {row === undefined ? null : (
        <List>
          <CheckLine info={info} standing={standing} here={here} row={row} />
        </List>
      )}
      {standing.dialog}
    </Awaited>
  );
}

function AddonsStep(props: StepProps) {
  const { info, t } = props;
  return (
    <>
      <Activation info={info} />
      <Choices info={info} t={t}>
        {(layers) =>
          addOnRows(layers).map((row) => <AddOnRow key={row.key} info={info} row={row} words={t} />)
        }
      </Choices>
    </>
  );
}

/** The event's checklist and the code to try it with, as on its own page before the start. */
function Launch({ info }: Pick<StepProps, "info">) {
  return <LaunchBoard info={info} launch={useLaunch(info)} />;
}

function ReviewStep(props: StepProps) {
  const { info, facts, t, flow } = props;
  return (
    <>
      {FACE[facts.statusNow] === "before" ? <Launch info={info} /> : null}
      <Fold group title={t("setup.stepsList")}>
        <StepList language={info.language} t={t} flow={flow} lastStep={SETUP_STEP_COUNT - 1} />
      </Fold>
    </>
  );
}

const BODIES: Readonly<Record<SetupStep, (props: StepProps) => ReactNode>> = {
  basics: BasicsStep,
  join: JoinStep,
  quests: QuestsStep,
  rewards: RewardsStep,
  sponsors: SponsorsStep,
  screens: ScreensStep,
  look: LookStep,
  messages: MessagesStep,
  addons: AddonsStep,
  review: ReviewStep,
};

/**
 * What a step asks for: the same forms, switches and pages as in the event's menu, so a choice made here is the choice
 * made there (FR-1753).
 */
export function StepBody({ step, ...props }: StepProps & Readonly<{ step: SetupStep }>) {
  const Body = BODIES[step];
  return <Body {...props} />;
}
