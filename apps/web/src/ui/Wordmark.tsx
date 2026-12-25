import { EXPEDITION } from "@questify/shared";
import { WEB_ART } from "#src/lib/art-names.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";
import styles from "#src/ui/shell.module.css";

/**
 * The symbol and the lettering are one picture with one name, in either reading direction. The name stays where a small
 * bar shows the symbol alone, and when the symbol cannot be loaded.
 */
export function Wordmark() {
  const { name } = EXPEDITION;
  return (
    <span className={styles.name} role="img" aria-label={name} dir="ltr">
      <ArtImage className={styles.logo} src={WEB_ART.mark} width={32} height={32} />
      <bdi>{name}</bdi>
    </span>
  );
}
