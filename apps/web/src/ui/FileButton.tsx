"use client";

import type { Language } from "@questify/shared";
import { useId, useState, type InputHTMLAttributes } from "react";
import { translatorFor } from "#src/lib/language.ts";
import { useFieldWiring } from "#src/ui/Field.tsx";
import { ShortLine } from "#src/ui/Text.tsx";
import styles from "#src/ui/media.module.css";

/**
 * Choosing a file: a button in the page's language and the chosen file's name, in place of the browser's own English
 * control. The real file input is still there out of sight, so a `Field` around it names it and marks what is wrong with
 * it, the keyboard reaches it and a test can fill it. `fileName` shows the name of a file that is already kept.
 */
export function FileButton({
  language,
  label,
  fileName,
  onChange,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value"> &
  Readonly<{
    language: Language;
    /** What the button says; "Choose a file" without it. */
    label?: string | undefined;
    fileName?: string | null | undefined;
  }>) {
  const wiring = useFieldWiring(props);
  const ownId = useId();
  const id = props.id ?? wiring.id ?? ownId;
  const [chosen, setChosen] = useState<string | null>(null);
  const shown = fileName === undefined ? chosen : fileName;
  return (
    <span className={styles.file}>
      <input
        {...wiring}
        {...props}
        id={id}
        type="file"
        className={styles.fileInput}
        onChange={(changed) => {
          setChosen(changed.currentTarget.files?.[0]?.name ?? null);
          onChange?.(changed);
        }}
      />
      <label htmlFor={id} className={styles.fileLabel}>
        {label ?? translatorFor(language)("studio.file.choose")}
      </label>
      {shown === null ? null : (
        <span className={styles.fileName}>
          <ShortLine>{shown}</ShortLine>
        </span>
      )}
    </span>
  );
}
