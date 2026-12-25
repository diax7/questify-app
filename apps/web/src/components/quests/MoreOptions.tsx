"use client";

import {
  QUEST_TYPES,
  formatNumber,
  isLivePoll,
  parseVerification,
  termFor,
  type MessageKey,
  type QuestVerification,
} from "@questify/shared";
import { useId } from "react";
import { Fold } from "#src/components/event/Fold.tsx";
import styles from "#src/components/quests/form.module.css";
import { ItemSelect } from "#src/components/quests/ItemSelect.tsx";
import { QuestNumber, type QuestPart } from "#src/components/quests/quest-part.tsx";
import { useEventTerms, useTranslator } from "#src/components/TermsScope.tsx";
import { VERIFY_NAMES } from "#src/lib/change-values.ts";
import { toggledVerification } from "#src/lib/quest-form-rules.ts";
import type { QuestDraft } from "#src/lib/quests.ts";
import { Muted } from "#src/ui/Feedback.tsx";
import { Checkbox, FieldGroup } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { InfoTip } from "#src/ui/InfoTip.tsx";

/** Whether it is verified as every new quest of its kind is. */
const verifiedAsUsual = ({ type, verification }: QuestDraft): boolean =>
  JSON.stringify(verification) === JSON.stringify(parseVerification(type, undefined) ?? []);

/** Whether a quest uses anything that is folded away here: then it stands open. */
const isUsed = (draft: QuestDraft): boolean =>
  (draft.type !== "meet" && draft.repeatCap > 1) ||
  draft.itemId !== "" ||
  draft.firstBonusSaved !== null ||
  !(draft.visible || draft.flash) ||
  !verifiedAsUsual(draft);

/** How often each player can finish it, and the gift that comes with the first time. */
function Often(part: QuestPart) {
  const { place, form, busy } = part;
  const t = useTranslator(place.language);
  const { player } = useEventTerms();
  const { type, repeatCap, itemId } = form.draft;
  return (
    <FieldGroup layout="columns">
      {/* A meeting asks for this with its own fields. */}
      {QUEST_TYPES[type].oneTry || type === "meet" ? null : (
        <QuestNumber
          part={part}
          field="repeatCap"
          label={t("quests.field.repeatCap", { player: player[place.language].one })}
          value={repeatCap}
          change={(times) => form.set({ repeatCap: times })}
        />
      )}
      <ItemSelect
        place={place}
        info="questItems.pickerQuest"
        value={itemId}
        error={form.problem("itemId")}
        disabled={busy}
        change={(chosen) => form.set({ itemId: chosen })}
      />
    </FieldGroup>
  );
}

/** How much more the first players get, and how many of them. What somebody already has of it stays. */
function BonusNumbers(part: QuestPart) {
  const { place, form } = part;
  const { language } = place;
  const t = useTranslator(language);
  const { currency } = useEventTerms();
  const { firstBonusPoints, firstBonusSlots, firstBonusSaved: saved } = form.draft;
  const locked = saved?.locked === true;
  const given = formatNumber(saved?.given ?? 0, language);
  return (
    <FieldGroup layout="columns">
      <QuestNumber
        part={part}
        field="firstBonusPoints"
        label={t("builder.firstBonus.points", { currency: termFor(currency, language) })}
        info={
          locked ? (
            <InfoTip label={t("common.info")}>{t("builder.firstBonus.locked", { given })}</InfoTip>
          ) : undefined
        }
        value={firstBonusPoints}
        disabled={locked}
        change={(points) => form.set({ firstBonusPoints: points })}
      />
      <QuestNumber
        part={part}
        field="firstBonusSlots"
        label={t("builder.firstBonus.slots")}
        value={firstBonusSlots}
        change={(slots) => form.set({ firstBonusSlots: slots })}
      />
    </FieldGroup>
  );
}

/**
 * More for the first players (T-313, ADR-262). Switching it off after somebody got it stops it: they keep it, and nobody
 * else gets it.
 */
function FirstBonus(part: QuestPart) {
  const { place, form, busy } = part;
  const { language } = place;
  const t = useTranslator(language);
  const { firstBonusOn: on, firstBonusSaved: saved } = form.draft;
  return (
    <FieldGroup>
      <Checkbox
        label={t("builder.firstBonus.title")}
        checked={on}
        disabled={busy}
        onChange={({ target: { checked } }) =>
          form.set({ firstBonusOn: checked, firstBonusStop: !checked && saved?.locked === true })
        }
      />
      {saved === null ? null : (
        <Muted>
          {t("builder.firstBonus.listLeft", {
            slots: formatNumber(saved.slots, language),
            left: formatNumber(saved.left, language),
          })}
        </Muted>
      )}
      {on ? <BonusNumbers {...part} /> : null}
    </FieldGroup>
  );
}

/** What a team has to know about a way, behind its info button. */
const WAY_NOTES: Readonly<Partial<Record<QuestVerification, MessageKey>>> = {
  screen_qr: "quests.verification.screenQrHint",
  kiosk: "quests.verification.kioskHint",
};

/**
 * How a scan is verified (FR-301), at least one way. NFC keeps the printed code as its backup (FR-313), and a code on a
 * screen never stands beside a printed one (ADR-240): choosing one side leaves the other.
 */
function Verification({ place: { language }, form, busy }: QuestPart) {
  const t = useTranslator(language);
  const id = useId();
  const { type, verification } = form.draft;
  const offered: readonly QuestVerification[] = QUEST_TYPES[type].verifications;
  // No way at all, or one that is fixed (ADR-197): nothing to choose.
  if (offered.length < 2) {
    return null;
  }
  const error = form.problem("verification");
  const wrong = error === undefined ? {} : { "aria-invalid": true, "aria-describedby": id };
  return (
    <FieldGroup legend={t("quests.verification")} layout="choices">
      {offered.map((way, at) => {
        const note = WAY_NOTES[way];
        return (
          <Checkbox
            key={way}
            label={t(VERIFY_NAMES[way])}
            info={note === undefined ? undefined : infoTip(t, note)}
            checked={verification.includes(way)}
            disabled={busy || (way === "quest_qr" && verification.includes("nfc"))}
            {...(at === 0 ? wrong : {})}
            onChange={({ target }) =>
              form.set({
                verification: toggledVerification(offered, verification, way, target.checked),
              })
            }
          />
        );
      })}
      {error === undefined ? null : (
        <p id={id} role="alert" className={styles.rowError}>
          {error}
        </p>
      )}
    </FieldGroup>
  );
}

/** What most quests do without: a limit, a gift, more for the first players, another way to verify it, and hiding it. */
export function MoreOptions(part: QuestPart) {
  const { place, form, busy } = part;
  const t = useTranslator(place.language);
  const { type, config, flash, visible } = form.draft;
  return (
    <Fold title={t("editors.quest.more")} open={isUsed(form.before)}>
      <Often {...part} />
      <FirstBonus {...part} />
      <Verification {...part} />
      {/* What has a clock of its own is seen by it. */}
      {flash || isLivePoll(type, config) ? null : (
        <Checkbox
          label={t("quests.field.visible")}
          checked={visible}
          disabled={busy}
          onChange={({ target }) => form.set({ visible: target.checked })}
        />
      )}
    </Fold>
  );
}
