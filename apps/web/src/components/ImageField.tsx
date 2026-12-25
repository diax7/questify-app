"use client";

import {
  IMAGE_UPLOAD_BYTES,
  IMAGE_UPLOAD_TYPES,
  imageUploadPath,
  storedImageSchema,
  teamImagePath,
  type ImagePurpose,
  type Language,
} from "@questify/shared";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FaultText } from "#src/components/FieldFault.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { noticeEnded } from "#src/lib/session-ended.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { Button } from "#src/ui/Button.tsx";
import { Muted, Notice } from "#src/ui/Feedback.tsx";
import { Stack, Toolbar } from "#src/ui/Section.tsx";

/** The event whose images a page edits, and whether this server stores images at all (ADR-829). */
type ImageScopeValue = Readonly<{ organizerId: string; eventId: string; photos: boolean }>;

const ImageScopeContext = createContext<ImageScopeValue | null>(null);

/** Set once by the event's frame (the event layout), so every image field on its pages knows its event. */
export function ImageScope({
  children,
  ...value
}: ImageScopeValue & Readonly<{ children: ReactNode }>) {
  return <ImageScopeContext.Provider value={value}>{children}</ImageScopeContext.Provider>;
}

/** Whether the page may offer image fields: inside an event's frame, on a server with a bucket. */
export function useImagesOn(): boolean {
  return useContext(ImageScopeContext)?.photos === true;
}

/** The team's read path of one of this event's images, or null outside an event or on a server with no bucket. */
export function useTeamImageSrc(imageId: string | null | undefined): string | null {
  const scope = useContext(ImageScopeContext);
  return scope === null || !scope.photos || imageId === null || imageId === undefined
    ? null
    : teamImagePath(scope.organizerId, scope.eventId, imageId);
}

const UPLOAD_TIMEOUT_MS = 95_000;

/** Sends one file to the image door with a fresh Idempotency-Key: the new image's id, or the words of the refusal. */
async function send(
  scope: ImageScopeValue,
  purpose: ImagePurpose,
  file: File,
  problem: (body: unknown) => string,
): Promise<Readonly<{ id: string } | { error: string }>> {
  try {
    const response = await fetch(imageUploadPath(scope.organizerId, scope.eventId, purpose), {
      method: "POST",
      headers: { "content-type": file.type, "idempotency-key": crypto.randomUUID() },
      body: file,
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    });
    const body: unknown = await response.json().catch(() => undefined);
    noticeEnded(response.status, body);
    const stored = storedImageSchema.safeParse(body);
    return response.ok && stored.success ? { id: stored.data.imageId } : { error: problem(body) };
  } catch {
    return { error: problem(undefined) };
  }
}

/** Why a file is refused before it is sent: a type the server does not take, or over 8 MB. */
function fileProblem(file: File): "image.wrongType" | "image.tooLarge" | null {
  if (!(IMAGE_UPLOAD_TYPES as readonly string[]).includes(file.type)) return "image.wrongType";
  return file.size > IMAGE_UPLOAD_BYTES ? "image.tooLarge" : null;
}

/** The upload of one picked file: busy while it runs, the refusal's words when it fails, the new id when it worked. */
export function useImageUpload(
  language: Language,
  purpose: ImagePurpose,
  onChange: (next: string | null) => void,
) {
  const t = useTranslator(language);
  const scope = useContext(ImageScopeContext);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The form may have been changed while the file was on its way: the picture goes into the form as it is by then.
  const keep = useRef(onChange);
  useEffect(() => {
    keep.current = onChange;
  });
  const pick = async (file: File | undefined) => {
    if (file === undefined || scope === null) return;
    const refused = fileProblem(file);
    setProblem(refused === null ? null : t(refused));
    if (refused !== null) return;
    setBusy(true);
    const sent = await send(scope, purpose, file, (body) =>
      body === undefined ? t("image.failed") : describeProblem(body, language, t).text,
    );
    setBusy(false);
    if ("id" in sent) keep.current(sent.id);
    else setProblem(sent.error);
  };
  return { busy, problem, pick };
}

/** The stored image through the team's read door, or "No image" (also when the door refuses it or it fails to load). */
function ImagePreview({
  language,
  purpose,
  label,
  value,
}: Readonly<{ language: Language; purpose: ImagePurpose; label: string; value: string | null }>) {
  const t = useTranslator(language);
  const src = useTeamImageSrc(value);
  const [failed, setFailed] = useState<string | null>(null);
  if (src === null || failed === src) return <Muted>{t("image.none")}</Muted>;
  return (
    <img
      src={src}
      onError={() => setFailed(src)}
      alt={t("image.preview", { label })}
      referrerPolicy="no-referrer"
      decoding="async"
      style={{
        display: "block",
        inlineSize: "100%",
        maxInlineSize: purpose === "logo" || purpose === "icon" ? "8rem" : "20rem",
        blockSize: "auto",
        borderRadius: "var(--radius-md)",
      }}
    />
  );
}

/** Choose or Replace, and Remove once there is a picture. */
function ImageTools({
  language,
  label,
  value,
  busy,
  off,
  errorId,
  choose,
  remove,
}: Readonly<{
  language: Language;
  label: string;
  value: string | null;
  busy: boolean;
  off: boolean;
  /** Where the words of a refused save stand, when they are about this picture. */
  errorId: string | undefined;
  choose: () => void;
  remove: () => void;
}>) {
  const t = useTranslator(language);
  const pickText = busy
    ? t("image.uploading")
    : t(value === null ? "image.choose" : "image.replace");
  return (
    <Toolbar>
      <Button
        size="sm"
        disabled={off}
        aria-busy={busy}
        aria-label={`${pickText}: ${label}`}
        {...(errorId === undefined ? {} : { "aria-invalid": true, "aria-describedby": errorId })}
        onClick={choose}
      >
        {pickText}
      </Button>
      {value === null ? null : (
        <Button
          size="sm"
          disabled={off}
          aria-label={`${t("image.remove")}: ${label}`}
          onClick={remove}
        >
          {t("image.remove")}
        </Button>
      )}
    </Toolbar>
  );
}

/** What can be done with a picture; `shown`, the picture as players see it, stands beside the buttons. */
function Beside({ shown, children }: Readonly<{ shown: ReactNode; children: ReactNode }>) {
  return shown === undefined ? (
    children
  ) : (
    <Toolbar>
      {shown}
      {children}
    </Toolbar>
  );
}

/**
 * One organizer image of an event (ADR-829): a preview through the team's read door, a file picker (JPEG, PNG or WebP,
 * at most 8 MB, checked here and again by the server), Replace and Remove. It holds only the image's id; the holder's own
 * save names it, and a refused id comes back as that save's error. Shown only inside an event on a server with a bucket.
 */
export function ImageField({
  language,
  purpose,
  label,
  value,
  onChange,
  disabled = false,
  error,
  shown,
}: Readonly<{
  language: Language;
  purpose: ImagePurpose;
  label: string;
  value: string | null;
  onChange: (next: string | null) => void;
  disabled?: boolean;
  /** The picture as players see it, with or without one of its own; it stands beside the buttons, in place of the preview. */
  shown?: ReactNode;
  /** What a refused save says of it; its button then takes the focus, as a field does (`focusFirst`). */
  error?: string | undefined;
}>) {
  const errorId = useId();
  const input = useRef<HTMLInputElement>(null);
  const { busy, problem, pick } = useImageUpload(language, purpose, onChange);
  const on = useImagesOn();
  if (!on) return null;
  const off = disabled || busy;
  return (
    <Stack>
      <strong>{label}</strong>
      {shown === undefined ? (
        <ImagePreview language={language} purpose={purpose} label={label} value={value} />
      ) : null}
      <input
        ref={input}
        aria-label={label}
        type="file"
        accept={IMAGE_UPLOAD_TYPES.join(",")}
        hidden
        disabled={off}
        onChange={(event) => {
          void pick(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      <Beside shown={shown}>
        <ImageTools
          language={language}
          label={label}
          value={value}
          busy={busy}
          off={off}
          errorId={error === undefined ? undefined : errorId}
          choose={() => input.current?.click()}
          remove={() => onChange(null)}
        />
      </Beside>
      {error === undefined ? null : <FaultText id={errorId}>{error}</FaultText>}
      {problem === null ? null : (
        <Notice role="alert" tone="danger">
          {problem}
        </Notice>
      )}
    </Stack>
  );
}
