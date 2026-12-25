import { Button } from "#src/components/Controls.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { useBlock } from "#src/questify/use-block.ts";

/** Block a player where their name stands among other things (FR-1415), such as under their photo on the wall. */
export function BlockButton({
  username,
  onChange,
}: Readonly<{ username: string; onChange: (blocked: boolean) => void }>) {
  const { t } = useI18n();
  const { busy, ask } = useBlock(username, onChange);
  return <Button kind="quiet" label={t("block.action")} busy={busy} onPress={ask} />;
}
