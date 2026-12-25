"use client";

import { formatEventTime, formatNumber, type Language } from "@questify/shared";
import { useState } from "react";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { useChange, type Change } from "#src/components/organizer/use-change.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { ChoiceDialog } from "#src/components/quests/ChoiceDialog.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { tagsOf, type TagLine } from "#src/lib/nfc-tags.ts";
import { textFor, type Bilingual, type QuestView } from "#src/lib/quests.ts";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Field, Select } from "#src/ui/Field.tsx";
import { InfoTip } from "#src/ui/InfoTip.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** The event's other scan quests with NFC on, where a tag can go. */
type Targets = readonly Readonly<{ id: string; title: Bilingual }>[];

/** Which quest a tag is to belong to from now on. */
function MoveDialog({
  language,
  targets,
  busy,
  cancel,
  move,
}: Readonly<{
  language: Language;
  targets: Targets;
  busy: boolean;
  cancel: () => void;
  move: (questId: string) => void;
}>) {
  const t = useTranslator(language);
  const [to, setTo] = useState(targets[0]?.id ?? "");
  return (
    <ChoiceDialog
      language={language}
      title={t("tags.move")}
      busy={busy}
      cancel={cancel}
      label={t("tags.move")}
      confirm={() => move(to)}
    >
      <Field label={t("tags.moveTo")}>
        <Select value={to} disabled={busy} onChange={({ target }) => setTo(target.value)}>
          {targets.map(({ id, title }) => (
            <option key={id} value={id}>
              {textFor(title, language)}
            </option>
          ))}
        </Select>
      </Field>
    </ChoiceDialog>
  );
}

/** One tag: its name, what is wrong with it, its taps, and who wrote it. */
function TagRow({
  language,
  tag,
  menu,
}: Readonly<{ language: Language; tag: TagLine; menu: MenuItems }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const count = (number: number) => formatNumber(number, language);
  const time = (at: string) => formatEventTime(new Date(at), zone, language);
  const { label, locked, status, copies, unchecked, taps, lastTapAt, writtenBy } = tag;
  return (
    <ListRow
      language={language}
      title={label === "" ? t("tags.unnamed") : label}
      icon="phone"
      state={
        <>
          {status === "revoked" ? <Badge>{t("tags.revoked")}</Badge> : null}
          {locked ? <Badge>{t("tags.locked")}</Badge> : null}
          {copies > 0 ? (
            <Badge tone="warning">{t("tags.copies", { count: count(copies) })}</Badge>
          ) : null}
        </>
      }
      facts={[
        t("tags.taps", { count: count(taps) }),
        unchecked > 0 ? t("tags.unchecked", { count: count(unchecked) }) : null,
        lastTapAt === null ? null : t("tags.lastTap", { at: time(lastTapAt) }),
        writtenBy === null ? null : t("tags.writtenBy", { name: writtenBy }),
      ]}
      menu={menu}
    />
  );
}

const post = (path: string, payload = {}): Change => ({ method: "POST", path, payload });

/** What can be done with a quest's tags; each change is asked about first, because a tag on a wall is not in sight here. */
function useTagActions(language: Language, api: string, questId: string) {
  const t = useTranslator(language);
  const { busy, change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const [moving, setMoving] = useState<TagLine | null>(null);
  return {
    busy,
    dialog,
    moving,
    setMoving,
    move: async (to: string) => {
      if (moving !== null) {
        await change(post(`/nfc-tags/${moving.id}/move`, { questId: to }));
      }
      setMoving(null);
    },
    revoke: ({ id, label }: TagLine) =>
      ask({
        title: t("editors.tags.revokeTitle"),
        body: t("editors.tags.revokeBody"),
        facts: <strong>{label === "" ? t("tags.unnamed") : label}</strong>,
        confirmLabel: t("tags.revoke"),
        tone: "danger",
        run: () => change(post(`/nfc-tags/${id}/revoke`)),
      }),
    revokeAll: () =>
      ask({
        title: t("tags.revokeAll"),
        body: t("tags.revokeAllConfirm"),
        confirmLabel: t("tags.revokeAll"),
        tone: "danger",
        run: () => change(post(`/quests/${questId}/nfc-tags/revoke-all`)),
      }),
  };
}

const NONE: readonly TagLine[] = [];

/** A quest's NFC tags (T-308, F-105): each with its taps and possible copies. They are written from a phone, never here. */
export function TagsDrawer({
  language,
  api,
  quest,
  targets,
  over,
  close,
}: Readonly<{
  language: Language;
  api: string;
  quest: QuestView;
  targets: Targets;
  /** The event has ended: nothing about its tags changes any more. */
  over: boolean;
  close: () => void;
}>) {
  const t = useTranslator(language);
  const read = useEventRead(`${api}/quests/${quest.id}/nfc-tags`, tagsOf, api);
  const tags = read.state.kind === "ready" ? read.state.value : NONE;
  const actions = useTagActions(language, api, quest.id);
  const works = tags.some(({ status }) => status === "active");
  const taken = quest.verification.includes("nfc");
  const menuOf = (tag: TagLine): MenuItems =>
    over || tag.status === "revoked"
      ? []
      : [
          targets.length > 0 && {
            label: t("tags.move"),
            icon: "switch",
            select: () => actions.setMoving(tag),
          },
          {
            label: t("tags.revoke"),
            icon: "blocked",
            danger: true,
            select: () => actions.revoke(tag),
          },
        ];
  return (
    <Drawer
      language={language}
      title={textFor(quest.title, language)}
      menu={[
        !over &&
          works && {
            label: t("tags.revokeAll"),
            icon: "blocked",
            danger: true,
            select: actions.revokeAll,
          },
      ]}
      close={close}
      busy={actions.busy}
    >
      <DrawerPart
        title={t("tags.title")}
        info={
          <InfoTip label={t("common.info")}>
            {t("tags.basicNote")} {t("tags.qrNote")}
          </InfoTip>
        }
      >
        <Awaited language={language} read={read}>
          {tags.length === 0 ? (
            <StateView art="quest-scan" title={t(taken ? "tags.empty" : "editors.tags.off")} />
          ) : (
            <List label={t("tags.title")}>
              {tags.map((tag) => (
                <TagRow key={tag.id} language={language} tag={tag} menu={menuOf(tag)} />
              ))}
            </List>
          )}
        </Awaited>
      </DrawerPart>
      {actions.moving === null ? null : (
        <MoveDialog
          language={language}
          targets={targets}
          busy={actions.busy}
          cancel={() => actions.setMoving(null)}
          move={(to) => void actions.move(to)}
        />
      )}
      {actions.dialog}
    </Drawer>
  );
}
