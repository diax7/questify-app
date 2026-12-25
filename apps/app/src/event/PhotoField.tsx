import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, type MessageKey } from "@questify/shared";
import { createContext, useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Alarm } from "#src/components/Controls.tsx";
import { Note } from "#src/components/Note.tsx";
import { RoundButton } from "#src/components/RoundButton.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import {
  canTakePhoto,
  lostPhoto,
  photoFor,
  photoPickerPresent,
  pickPhoto,
} from "#src/event/photo-picker.ts";
import {
  draftOf,
  pickLine,
  uploadDraft,
  type PhotoDraft,
  type PickedPhoto,
  type UploadAnswer,
} from "#src/event/photos.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { Enter } from "#src/motion/Enter.tsx";
import { sounds } from "#src/platform/sound.ts";

/**
 * Whether this server stores photos (T-301b), as the event's Home said: the help form offers a photo only then. Off by
 * default, so a server without a bucket (or an older one) never shows a photo it would refuse.
 */
export const PhotosOn = createContext(false);

type Source = "camera" | "library";

/** The photo a field shows, and what a person can do with it there. */
export type PhotoFieldState = Readonly<{
  photo: PickedPhoto | null;
  /** Why the last one could not be taken or chosen. */
  note: MessageKey | null;
  uploading: boolean;
  pick: (source: Source) => Promise<void>;
  clear: () => void;
}>;

export type PhotoDraftState = PhotoFieldState &
  Readonly<{
    draft: PhotoDraft | null;
    /**
     * Uploads the draft once (a retry keeps its key); answers its id, or why it could not. `fresh` forgets the id and the
     * key first and uploads again, for a photo the server called unusable (its slot was swept before the send).
     */
    upload: (path: string, fresh?: boolean) => Promise<UploadAnswer>;
  }>;

/** Takes or chooses a photo. `place` is what it is for: a photo Android loses while its camera is open comes back there. */
export async function choosePhoto(
  source: Source,
  place: string,
): Promise<Readonly<{ draft: PhotoDraft | null; note: MessageKey | null }>> {
  void photoFor(keyValueStore, place);
  const answer = await pickPhoto(source);
  void photoFor(keyValueStore, null);
  return { draft: answer.kind === "picked" ? draftOf(answer.photo) : null, note: pickLine(answer) };
}

/** Brings back the photo Android lost behind its camera to the place it was taken for. */
export function useLostPhoto(place: string, found: (draft: PhotoDraft) => void): void {
  const latest = useRef(found);
  latest.current = found;
  useEffect(() => {
    void lostPhoto(keyValueStore, place).then((photo) => {
      if (photo !== null) latest.current(draftOf(photo));
    });
  }, [place]);
}

const HELP = "help";

/** The photo of a request for help (T-301b): taken or chosen, looked at, changed or removed, uploaded once. */
export function usePhotoDraft(): PhotoDraftState {
  const [draft, setDraft] = useState<PhotoDraft | null>(null);
  const [note, setNote] = useState<MessageKey | null>(null);
  const [uploading, setUploading] = useState(false);
  useLostPhoto(HELP, (found) => setDraft((current) => current ?? found));
  const pick = async (source: Source) => {
    const chosen = await choosePhoto(source, HELP);
    setNote(chosen.note);
    if (chosen.draft !== null) setDraft(chosen.draft);
  };
  const upload = async (path: string, fresh = false): Promise<UploadAnswer> => {
    if (draft === null) return { kind: "network" };
    const current = fresh ? draftOf(draft.photo) : draft;
    setUploading(true);
    const answer = await uploadDraft(api.session, path, current);
    setUploading(false);
    setDraft(answer.kind === "uploaded" ? { ...current, photoId: answer.photoId } : current);
    return answer;
  };
  const photo = draft === null ? null : draft.photo;
  return { draft, photo, note, uploading, pick, clear: () => setDraft(null), upload };
}

/** One of the two ways to a photo: a tile as wide as the other one. */
function PhotoTile({
  icon,
  label,
  disabled,
  onPress,
}: Readonly<{ icon: LineIcon; label: string; disabled: boolean; onPress: () => void }>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        sounds.cue("tap");
        onPress();
      }}
      style={({ pressed }) => [s.tile, disabled && s.dim, pressed && s.pressed]}
    >
      <Ionicons name={icon} size={32} color={c.pine} aria-hidden />
      <AppText variant="label" style={s.name}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** The photo as it will be sent, with the way to take it out again at its corner. */
function Preview({
  photo,
  uploading,
  disabled,
  onClear,
}: Readonly<{ photo: PickedPhoto; uploading: boolean; disabled: boolean; onClear: () => void }>) {
  const { t } = useI18n();
  return (
    <Enter from={0.96} rise={0} style={s.frame}>
      <Image
        source={{ uri: photo.uri }}
        accessibilityLabel={t("photo.preview")}
        style={[s.photo, uploading && s.dim]}
        resizeMode="cover"
      />
      <View style={s.corner}>
        <RoundButton icon="close" label={t("photo.remove")} disabled={disabled} onPress={onClear} />
      </View>
      {uploading ? (
        <View accessibilityLiveRegion="polite" style={s.sending}>
          <Tag raised icon="cloud-upload-outline" label={t("photo.uploading")} />
        </View>
      ) : null}
    </Enter>
  );
}

/**
 * Take or choose a photo, then its preview with Remove, which offers both again (T-301b). In a build without the picker (an update
 * that reached an older binary) it asks for an app update instead. Only the event team sees the photo (FR-205).
 */
export function PhotoField({
  state,
  disabled,
}: Readonly<{ state: PhotoFieldState; disabled: boolean }>) {
  const { t } = useI18n();
  const { photo, note, uploading } = state;
  if (!photoPickerPresent()) return <Note art={IDEA_ART.device} text={t("photo.updateApp")} />;
  const busy = disabled || uploading;
  return (
    <View style={s.field}>
      {photo === null ? (
        <View style={s.tiles}>
          {canTakePhoto() ? (
            <PhotoTile
              icon="camera-outline"
              label={t("photo.take")}
              disabled={busy}
              onPress={() => void state.pick("camera")}
            />
          ) : null}
          <PhotoTile
            icon="image-outline"
            label={t("photo.choose")}
            disabled={busy}
            onPress={() => void state.pick("library")}
          />
        </View>
      ) : (
        <Preview photo={photo} uploading={uploading} disabled={busy} onClear={state.clear} />
      )}
      {note === null ? null : <Alarm text={t(note)} />}
    </View>
  );
}

const s = StyleSheet.create({
  field: { gap: 10 },
  tiles: { flexDirection: "row", gap: 10 },
  tile: {
    flex: 1,
    minHeight: 112,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.rule,
    backgroundColor: c.ivory,
  },
  name: { textAlign: "center" },
  pressed: { transform: [{ translateY: 1 }, { scale: 0.98 }] },
  dim: { opacity: 0.55 },
  frame: { borderRadius: 20, overflow: "hidden", backgroundColor: c.sand },
  photo: { width: "100%", aspectRatio: 4 / 3 },
  corner: { position: "absolute", top: 10, end: 10 },
  sending: { position: "absolute", bottom: 10, start: 10 },
});
