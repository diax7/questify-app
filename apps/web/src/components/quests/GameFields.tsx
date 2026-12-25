"use client";

import {
  GAME_ATTEMPTS,
  GAME_IMAGE_LIMITS,
  GAME_LEVELS,
  GAME_LEVEL_KEYS,
  GAME_NAMES,
  GAME_NAME_KEYS,
  LEVELS,
  gameTarget,
  isGameLevel,
  isGameName,
  targetWords,
  type GameName,
  type MessageKey,
} from "@questify/shared";
import { Segments } from "#src/components/event/Choices.tsx";
import { Fold } from "#src/components/event/Fold.tsx";
import { ImageField, useImagesOn } from "#src/components/ImageField.tsx";
import { QuestNumber, numberIn, type QuestPart } from "#src/components/quests/quest-part.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { isRecord } from "#src/lib/is-record.ts";
import { without, type Config } from "#src/lib/quest-config.ts";
import { Muted } from "#src/ui/Feedback.tsx";
import { Checkbox, FieldGroup } from "#src/ui/Field.tsx";

/** The minutes between rounds that unlimited attempts start with. */
const FIRST_COOLDOWN = 30;

type Art = Readonly<{ field: "faces" | "picture" | "items"; most: number; label: MessageKey }>;

/** Which pictures of the organizer's own a game takes; tap rush has none. */
const ART: Readonly<Partial<Record<GameName, Art>>> = {
  memory_match: { field: "faces", most: GAME_IMAGE_LIMITS.faces, label: "image.face" },
  slide_puzzle: { field: "picture", most: 1, label: "image.puzzle" },
  catch: { field: "items", most: GAME_IMAGE_LIMITS.items, label: "image.item" },
};

/** The pictures a game has now, as a list also where it takes only one. */
function picturesIn(config: Config, { field }: Art): readonly string[] {
  const images = isRecord(config["images"]) ? config["images"] : {};
  const held = field === "picture" ? [images[field]] : images[field];
  return Array.isArray(held) ? held.filter((id): id is string => typeof id === "string") : [];
}

function withPictures(config: Config, { field }: Art, ids: readonly string[]): Config {
  const rest = without(config, "images");
  const held = field === "picture" ? ids[0] : ids;
  return ids.length === 0 ? rest : { ...rest, images: { [field]: held } };
}

/** The organizer's own pictures in the game (T-305b); the game draws its own for the rest. */
function GameArt({ part, art }: Readonly<{ part: QuestPart; art: Art }>) {
  const { place, form, busy } = part;
  const t = useTranslator(place.language);
  const { config } = form.draft;
  const ids = picturesIn(config, art);
  const save = (next: readonly string[]) => form.configure(withPictures(config, art, next));
  // One more place than there are pictures, while it takes more.
  const places: readonly (string | null)[] = ids.length < art.most ? [...ids, null] : ids;
  return (
    <Fold title={t("image.gameArt")} open={ids.length > 0}>
      <FieldGroup layout="columns">
        {places.map((id, at) => (
          <ImageField
            key={id === null ? "new" : `${at}:${id}`}
            language={place.language}
            purpose={art.field === "picture" ? "picture" : "icon"}
            label={t(art.label, { n: at + 1 })}
            value={id}
            disabled={busy}
            onChange={(picked) =>
              save(
                places
                  .map((old, index) => (index === at ? picked : old))
                  .filter((one): one is string => one !== null),
              )
            }
          />
        ))}
      </FieldGroup>
    </Fold>
  );
}

/** How often a player can try: a few times, or without end with a wait between the rounds. */
function Attempts(part: QuestPart) {
  const { place, form, busy } = part;
  const t = useTranslator(place.language);
  const { config } = form.draft;
  const unlimited = config["attempts"] === null;
  return (
    <>
      <Checkbox
        label={t("editors.quest.unlimited")}
        checked={unlimited}
        disabled={busy}
        onChange={({ target }) =>
          form.configure({
            ...config,
            attempts: target.checked ? null : GAME_ATTEMPTS.default,
            cooldownMinutes: target.checked ? FIRST_COOLDOWN : null,
          })
        }
      />
      {unlimited ? (
        <QuestNumber
          part={part}
          field="cooldown"
          label={t("editors.quest.cooldown")}
          value={numberIn(config, "cooldownMinutes")}
          change={(cooldownMinutes) => form.configure({ ...config, cooldownMinutes })}
        />
      ) : (
        <QuestNumber
          part={part}
          field="attempts"
          label={t("editors.quest.attempts")}
          value={numberIn(config, "attempts")}
          change={(attempts) => form.configure({ ...config, attempts })}
        />
      )}
    </>
  );
}

/** A mini-game (T-305, FR-1804 to FR-1807): which one, how hard, what a player has to reach, and how often. */
export function GameFields(part: QuestPart) {
  const { place, form, busy } = part;
  const { language } = place;
  const t = useTranslator(language);
  const { config } = form.draft;
  const game = isGameName(config["game"]) ? config["game"] : "memory_match";
  const level = isGameLevel(config["level"]) ? config["level"] : "easy";
  const art = ART[game];
  const pictures = useImagesOn();
  return (
    <>
      <Segments
        legend={t("quests.game.game")}
        options={GAME_NAMES.map((name) => ({ value: name, label: t(GAME_NAME_KEYS[name]) }))}
        value={game}
        disabled={busy}
        // The pictures of one game do not fit another.
        change={(chosen) => form.configure({ ...without(config, "images"), game: chosen })}
      />
      <FieldGroup>
        <Segments
          legend={t("quests.game.level")}
          options={GAME_LEVELS.map((name) => ({ value: name, label: t(GAME_LEVEL_KEYS[name]) }))}
          value={level}
          disabled={busy}
          change={(chosen) => form.configure({ ...config, level: chosen })}
        />
        <Muted>{targetWords(t, gameTarget(game, LEVELS[game][level]), language)}</Muted>
      </FieldGroup>
      <Attempts {...part} />
      {art !== undefined && pictures ? <GameArt key={game} part={part} art={art} /> : null}
    </>
  );
}
