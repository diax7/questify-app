"use client";

import type { Language } from "@questify/shared";
import { CheersPanel } from "#src/components/CheersPanel.tsx";
import { FinalePanel } from "#src/components/FinalePanel.tsx";
import { eventApi, eventPages, useEventInfo } from "#src/components/organizer/EventScope.tsx";
import { PairedScreens } from "#src/components/organizer/PairedScreens.tsx";
import { MissingScenes, SceneList } from "#src/components/organizer/SceneList.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useScenes, type Scenes } from "#src/components/organizer/use-scenes.ts";
import { PhotoWallPanel } from "#src/components/PhotoWallPanel.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import type { DeviceLine } from "#src/lib/devices.ts";
import { missingOf, pairedScreensOf, type BigScreenPlan } from "#src/lib/scene-plan.ts";
import { setupPath, stepOfPage } from "#src/lib/setup.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Section, Stack } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Props = Readonly<{ language: Language; organizerId: string; eventId: string; owner: boolean }>;

/** This page's address after the event's own. */
const SLUG = "big-screen";

/** So a screen that was just paired, and one that went silent, show by themselves. */
const SCREENS_EVERY_MS = 15_000;

/** The page's menu: the guided setup's step about the screens, opened alone (FR-1756). */
function PageMenu({ language, organizerId, eventId }: Props) {
  const t = useTranslator(language);
  const step = stepOfPage(SLUG);
  const event = { language, organizerId, eventId };
  return (
    <RowMenu
      language={language}
      items={[
        step !== undefined && {
          label: t("setup.explain"),
          icon: "help",
          href: setupPath(event, { step, only: true, from: SLUG }),
          changes: true,
        },
      ]}
    />
  );
}

/** The big screen is an add-on: until Questify gives it to the event, the page says so and where to ask (OD-55). */
function NotIncluded({ language, owner, pages }: Props & Readonly<{ pages: string }>) {
  const t = useTranslator(language);
  return (
    <StateView
      art="padlock"
      title={t("studio.empty.notIncluded")}
      action={
        owner ? (
          <ButtonLink variant="primary" href={`${pages}/features`}>
            {t("studio.empty.notIncluded.action")}
          </ButtonLink>
        ) : null
      }
    />
  );
}

type Screens = ReturnType<typeof useEventRead<readonly DeviceLine[]>>;

/** The paired screens, the scenes they show and their order, then the photo wall, the cheers and the finale. */
function Parts({
  pages,
  screens,
  scenes,
  plan,
  ...props
}: Props & Readonly<{ pages: string; screens: Screens; scenes: Scenes; plan: BigScreenPlan }>) {
  const t = useTranslator(props.language);
  const standing = useEventInfo()?.facts?.statusNow;
  const missing = missingOf(plan, standing === "ended" || standing === "archived");
  return (
    <>
      <PairedScreens
        language={props.language}
        read={screens}
        screens={screens.state.kind === "ready" ? screens.state.value : []}
        devices={`${pages}/devices`}
      />
      <Section title={t("bigScreen.scenes")}>
        <SceneList language={props.language} rows={scenes.rows} change={scenes.change} />
        <MissingScenes
          language={props.language}
          missing={missing}
          pages={pages}
          owner={props.owner}
        />
      </Section>
      {plan.offered.includes("photo") ? <PhotoWallPanel {...props} /> : null}
      <CheersPanel {...props} />
      <FinalePanel {...props} />
    </>
  );
}

/**
 * What stands under the page's title: the page's parts, or why they are not there. The scenes and the screens are read at
 * once, and the page waits for both, so nothing in it moves down when the second answer comes.
 */
function Body(props: Props) {
  const { language } = props;
  const t = useTranslator(language);
  const api = eventApi(props);
  const pages = eventPages(props);
  const scenes = useScenes(`${api}/${SLUG}`, language);
  const screens = useEventRead(`${api}/devices`, pairedScreensOf, api, SCREENS_EVERY_MS);
  if (scenes.failed) {
    return <Failed language={language} retry={scenes.retry} />;
  }
  if (scenes.plan === null || screens.state.kind === "loading") {
    return <Skeleton label={t("common.loading")} />;
  }
  return scenes.plan.enabled ? (
    <Parts {...props} pages={pages} screens={screens} scenes={scenes} plan={scenes.plan} />
  ) : (
    <NotIncluded {...props} pages={pages} />
  );
}

/**
 * The event's Big screen page (T-504, FR-631, FR-1612): the paired screens, and the scenes they show, to switch on and off
 * and put in order. Each change is saved at once, and the screens follow within seconds. The photo wall, the cheers
 * moment (T-509) and the finale (T-307b) follow it.
 */
export function BigScreenPanel(props: Props) {
  const t = useTranslator(props.language);
  return (
    <Stack as="section" aria-labelledby="big-screen-title">
      <PageHeader
        titleId="big-screen-title"
        title={t("bigScreen.title")}
        info={infoTip(t, "bigScreen.intro")}
        menu={<PageMenu {...props} />}
      />
      <Body {...props} />
    </Stack>
  );
}
