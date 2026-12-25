"use client";

import { formatNumber, type AdminQuest, type AdminQuestify, type Language } from "@questify/shared";
import { useId, useState } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import styles from "#src/components/console/console.module.css";
import { Part } from "#src/components/console/Parts.tsx";
import views from "#src/components/console/player-view.module.css";
import { CampaignDrawer } from "#src/components/console/QuestifyCampaign.tsx";
import { Goes, Phase, nameOf, windowOf } from "#src/components/console/QuestifyParts.tsx";
import { QuestDrawer } from "#src/components/console/QuestifyQuest.tsx";
import own from "#src/components/console/questify.module.css";
import { useRowsFocus } from "#src/components/console/use-rows-focus.ts";
import { useTab } from "#src/components/console/use-tab.ts";
import { useUnchanged, type Source } from "#src/components/console/use-unchanged.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { textIn } from "#src/lib/console-daily.ts";
import {
  METRIC_ART,
  QUESTIFY_API,
  campaignIn,
  currentOf,
  goalOf,
  newQuestIn,
  openedBy,
  pastOf,
  phaseOf,
  questIn,
  readAdminQuestify,
  refusalOf,
  saudiStamp,
  takesQuests,
  type Campaign,
} from "#src/lib/console-questify.ts";
import { translatorFor } from "#src/lib/language.ts";
import { finishedIn, type Place } from "#src/lib/questify-becoming.ts";
import { dayOf } from "#src/lib/saudi-time.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useNow } from "#src/lib/use-now.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge, Muted, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { Tabs } from "#src/ui/Tabs.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Speaks = Readonly<{ language: Language }>;
type View = Source<AdminQuestify>;

/** A quest as players meet it: its picture, its title, what it takes, how many finished it and what it pays. */
function QuestRow({
  language,
  quest,
  place,
  campaign,
  retire,
}: Speaks &
  Readonly<{
    quest: AdminQuest;
    place: Place;
    /** The name of its campaign, in a list that mixes them. */
    campaign?: string;
    /** Left out for one that is over: it can only be read. */
    retire?: () => void;
  }>) {
  const t = translatorFor(language);
  const { editing, editHref } = useDrawerAddress();
  const finished = finishedIn(quest, place, language);
  return (
    <ListRow
      language={language}
      art={METRIC_ART[quest.metric]}
      title={textIn(quest.title, language)}
      facts={[
        <span key="goal" className={own.takes}>
          <span className={own.goal}>{goalOf(quest, language)}</span>
          {quest.status === "draft" ? (
            <Badge>{t("console.questify.questStatus.draft")}</Badge>
          ) : finished === undefined ? null : (
            <span className={own.finished}>{finished}</span>
          )}
        </span>,
        campaign,
      ]}
      figure={
        <span className={own.pays}>
          {t("questifyQuests.xp", { xp: formatNumber(quest.xp, language) })}
        </span>
      }
      {...(retire === undefined
        ? {}
        : {
            href: editHref(quest.id),
            current: editing === quest.id,
            menu: [
              {
                label: t("console.questify.retireQuest"),
                icon: "blocked" as const,
                danger: true,
                select: retire,
              },
            ],
          })}
    />
  );
}

type Actions = ReturnType<typeof useActions>;

/** One of the actions of the page: its call, what is said after it, and the part of the page its question is about. */
type Action = Readonly<{
  path: string;
  says: string;
  about: (all: AdminQuestify) => unknown;
}>;

/**
 * What can be done from the page itself. Each is asked once, since none can be taken back, and is sent only while what
 * was asked about is still like that.
 */
function useActions(language: Language, source: View, reload: () => Promise<void>) {
  const t = translatorFor(language);
  const { say } = useToast();
  const { ask, dialog } = useConfirmation(language);
  const unchanged = useUnchanged(language);
  const { send } = useChange(language, QUESTIFY_API, (body) => {
    const refusal = refusalOf(body);
    return refusal === undefined ? undefined : t(refusal.key);
  });
  const post = async ({ path, says, about }: Action) => {
    const still = (await unchanged(source, about)) !== null;
    if (still && (await send({ method: "POST", path, payload: {} })) !== null) {
      say(says);
      await reload();
    }
  };
  const retire = (name: string, confirmLabel: string, action: Action) =>
    ask({
      title: t("hq.questify.retire.title", { name }),
      body: t("hq.questify.retire.body"),
      confirmLabel,
      tone: "danger",
      run: () => post(action),
    });
  return {
    dialog,
    retireQuest: ({ id, title }: AdminQuest) =>
      retire(textIn(title, language), t("console.questify.retireQuest"), {
        path: `/quests/${id}/retire`,
        says: t("console.questify.retiredQuest"),
        about: (all) => questIn(all, id),
      }),
    retireCampaign: (campaign: Campaign) =>
      retire(nameOf(campaign, language), t("console.questify.retireCampaign"), {
        path: `/campaigns/${campaign.id}/retire`,
        says: t("console.questify.retiredCampaign"),
        about: (all) => campaignIn(all, campaign.id),
      }),
    publish: (campaign: Campaign) =>
      ask({
        title: t("hq.questify.publish.title", { name: nameOf(campaign, language) }),
        body: t("hq.questify.publish.body"),
        facts: (
          <div className={own.goes}>
            <Goes language={language} campaign={campaign} />
          </div>
        ),
        confirmLabel: t("console.questify.publish"),
        run: () =>
          post({
            path: `/campaigns/${campaign.id}/publish`,
            says: t("console.questify.published"),
            about: (all) => campaignIn(all, campaign.id),
          }),
      }),
  };
}

/** The quests of one place in the order players see them, and the way to add one while it still takes some. */
function Quests({
  language,
  all,
  name,
  place,
  retire,
}: Speaks &
  Readonly<{
    all: readonly AdminQuest[];
    /** What the place is called. */
    name: string;
    place: Place;
    retire: (quest: AdminQuest) => void;
  }>) {
  const t = translatorFor(language);
  const { edit } = useDrawerAddress();
  const { campaign, now } = place;
  // Under a campaign that is still written the line with Publish says it.
  const saidBelow = campaign !== null && phaseOf(campaign, now) === "draft";
  return (
    <>
      {all.length === 0 ? (
        saidBelow ? null : (
          <Muted>{t("console.questify.noQuests")}</Muted>
        )
      ) : (
        <List ordered long label={name}>
          {all.map((quest) => (
            <QuestRow
              key={quest.id}
              language={language}
              quest={quest}
              place={place}
              retire={() => retire(quest)}
            />
          ))}
        </List>
      )}
      {takesQuests(campaign, now) ? (
        <Button size="sm" onClick={() => edit(newQuestIn(campaign?.id ?? null))}>
          <Icon name="plus" />
          {t("console.questify.newQuest")}
          <ScreenReaderOnly> {name}</ScreenReaderOnly>
        </Button>
      ) : null}
    </>
  );
}

/**
 * The end of a campaign that is still written, under its quests: what publishing brings and from when, then the button.
 * A start that has passed is moved first, since the server refuses it.
 */
function Publish({
  language,
  campaign,
  now,
  publish,
}: Speaks & Readonly<{ campaign: Campaign; now: number; publish: (campaign: Campaign) => void }>) {
  const t = translatorFor(language);
  const { edit } = useDrawerAddress();
  const id = useId();
  const name = <ScreenReaderOnly> {nameOf(campaign, language)}</ScreenReaderOnly>;
  const passed = Date.parse(campaign.startsAt) <= now;
  return (
    <div className={own.publish}>
      <div id={id} className={own.goes}>
        {passed ? (
          <p>{t("console.questify.conflict.startPassed")}</p>
        ) : (
          <Goes language={language} campaign={campaign} />
        )}
      </div>
      {passed ? (
        <Button size="sm" aria-describedby={id} onClick={() => edit(campaign.id)}>
          {t("console.questify.editCampaign")}
          {name}
        </Button>
      ) : (
        <Button size="sm" aria-describedby={id} onClick={() => publish(campaign)}>
          {t("console.questify.publish")}
          {name}
        </Button>
      )}
    </div>
  );
}

/** A campaign: when it runs, its quests, and what can be done with it. */
function CampaignPart({
  language,
  campaign,
  now,
  actions,
}: Speaks & Readonly<{ campaign: Campaign; now: number; actions: Actions }>) {
  const t = translatorFor(language);
  const { edit } = useDrawerAddress();
  const name = nameOf(campaign, language);
  const phase = phaseOf(campaign, now);
  return (
    <Part
      title={name}
      state={<Phase language={language} phase={phase} />}
      action={
        <RowMenu
          language={language}
          title={name}
          items={[
            {
              label: t("console.questify.editCampaign"),
              icon: "edit",
              select: () => edit(campaign.id),
            },
            {
              label: t("console.questify.retireCampaign"),
              icon: "blocked",
              danger: true,
              select: () => actions.retireCampaign(campaign),
            },
          ]}
        />
      }
    >
      <Muted>{windowOf(campaign, language, saudiStamp)}</Muted>
      <Quests
        language={language}
        all={campaign.quests}
        name={name}
        place={{ campaign, now }}
        retire={actions.retireQuest}
      />
      {phase === "draft" ? (
        <Publish language={language} campaign={campaign} now={now} publish={actions.publish} />
      ) : null}
    </Part>
  );
}

/** What players have now, what comes, and what is still being written. */
function Current({
  language,
  source,
  now,
  reload,
}: Speaks & Readonly<{ source: View; now: number; reload: () => Promise<void> }>) {
  const t = translatorFor(language);
  const { edit } = useDrawerAddress();
  const actions = useActions(language, source, reload);
  const { alwaysOn, campaigns } = currentOf(source.known, now);
  useRowsFocus(
    [alwaysOn, ...campaigns.map(({ quests }) => quests), campaigns].flat().map((one) => one.id),
  );
  const always = t("console.questify.alwaysOn");
  return (
    <>
      {alwaysOn.length + campaigns.length === 0 ? (
        <StateView
          art="guide-chest"
          title={t("console.questify.noQuests")}
          action={
            <Button onClick={() => edit(newQuestIn(null))}>
              <Icon name="plus" />
              {t("console.questify.newQuest")}
            </Button>
          }
        />
      ) : (
        <div className={styles.column}>
          <Part title={always}>
            <Quests
              language={language}
              all={alwaysOn}
              name={always}
              place={{ campaign: null, now }}
              retire={actions.retireQuest}
            />
          </Part>
          {campaigns.map((campaign) => (
            <CampaignPart
              key={campaign.id}
              language={language}
              campaign={campaign}
              now={now}
              actions={actions}
            />
          ))}
        </div>
      )}
      {actions.dialog}
    </>
  );
}

/** A campaign that is over; it opens to its quests. */
function PastCampaign({
  language,
  campaign,
  now,
}: Speaks & Readonly<{ campaign: Campaign; now: number }>) {
  const [opened, setOpened] = useState(false);
  const id = useId();
  const all = campaign.quests;
  return (
    <>
      <ListRow
        language={language}
        title={nameOf(campaign, language)}
        opens={all.length === 0 ? undefined : { id, opened, toggle: () => setOpened(!opened) }}
        state={<Phase language={language} phase={phaseOf(campaign, now)} />}
        facts={[windowOf(campaign, language, dayOf)]}
        figure={translatorFor(language)("hq.questify.quests", {
          count: formatNumber(all.length, language),
        })}
      />
      {opened ? (
        <li id={id} className={views.unfolded}>
          <List flat long label={nameOf(campaign, language)}>
            {all.map((quest) => (
              <QuestRow
                key={quest.id}
                language={language}
                quest={quest}
                place={{ campaign, now }}
              />
            ))}
          </List>
        </li>
      ) : null}
    </>
  );
}

/** What is over: it can be read, and nothing brings it back. */
function Past({ language, view, now }: Speaks & Readonly<{ view: AdminQuestify; now: number }>) {
  const t = translatorFor(language);
  const { campaigns, quests: stopped } = pastOf(view, now);
  if (campaigns.length + stopped.length === 0) {
    return <StateView art="guide-sleep" title={t("hq.questify.noPast")} />;
  }
  return (
    <div className={styles.column}>
      {campaigns.length === 0 ? null : (
        <Part title={t("console.questify.campaigns")}>
          <List>
            {campaigns.map((campaign) => (
              <PastCampaign key={campaign.id} language={language} campaign={campaign} now={now} />
            ))}
          </List>
        </Part>
      )}
      {stopped.length === 0 ? null : (
        <Part title={t("hq.questify.stopped")}>
          <List long>
            {stopped.map(({ quest, campaign }) => (
              <QuestRow
                key={quest.id}
                language={language}
                quest={quest}
                place={{ campaign, now }}
                {...(campaign === null ? {} : { campaign: nameOf(campaign, language) })}
              />
            ))}
          </List>
        </Part>
      )}
    </div>
  );
}

type Drawer = Speaks & Readonly<{ source: View; now: number; close: () => void; done: () => void }>;

/**
 * The drawer of a campaign or a quest, by its address. It stays while it is open, also when its campaign begins or a
 * colleague retires the quest meanwhile: what is typed is not lost, and the server says why it can't be saved any more.
 */
function Opened({ address, ...drawer }: Drawer & Readonly<{ address: string }>) {
  const found = openedBy(drawer.source.known, address, drawer.now);
  const [first] = useState(found);
  const opened = found ?? first;
  if (opened === null) {
    return null;
  }
  return opened.kind === "campaign" ? (
    <CampaignDrawer {...drawer} campaign={opened.campaign} />
  ) : (
    <QuestDrawer {...drawer} quest={opened.quest} campaign={opened.campaign} />
  );
}

/** The drawer the address opens: a new campaign, a new quest in its place, or one of what can still be changed. */
function OpenDrawer({
  reload,
  ...page
}: Speaks & Readonly<{ source: View; now: number; reload: () => Promise<void> }>) {
  const { editing, adding, close } = useDrawerAddress();
  const { saved } = useToast();
  const drawer = {
    ...page,
    close,
    done: () => {
      saved();
      close();
      void reload();
    },
  };
  if (adding) {
    return <CampaignDrawer {...drawer} campaign={null} />;
  }
  return editing === null ? null : <Opened key={editing} {...drawer} address={editing} />;
}

/**
 * Questify's own quests, which players have outside every event (T-403, FR-710, FR-711, ADR-187, ADR-296): those that
 * are always there and each campaign with its own, as players meet them. A quest is retired, never deleted, so what a
 * player earned with it stays.
 */
export function QuestifyPage({ language }: Speaks) {
  const t = translatorFor(language);
  const read = useConsoleRead(QUESTIFY_API, readAdminQuestify);
  const { reload, refresh } = read;
  const now = useNow();
  const { add } = useDrawerAddress();
  const [tab, show] = useTab(["current", "past"]);
  const title = t("console.questify.title");
  return (
    <Stack>
      <PageHeader
        title={title}
        info={infoTip(t, "hq.questify.info")}
        primary={
          <Button variant="primary" onClick={add}>
            <Icon name="plus" />
            {t("console.questify.newCampaign")}
          </Button>
        }
      />
      <Tabs
        label={title}
        items={(["current", "past"] as const).map((key) => ({
          key,
          label: t(`hq.questify.${key}`),
          current: tab === key,
          select: () => show(key),
        }))}
      />
      <Answer language={language} read={read}>
        {(view) => {
          if (now === null) {
            return null;
          }
          const source = {
            path: QUESTIFY_API,
            read: readAdminQuestify,
            known: view,
            renew: refresh,
          };
          const page = { language, source, now, reload };
          return (
            <>
              {tab === "past" ? (
                <Past language={language} view={view} now={now} />
              ) : (
                <Current {...page} />
              )}
              <OpenDrawer {...page} />
            </>
          );
        }}
      </Answer>
    </Stack>
  );
}
