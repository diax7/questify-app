import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { Row, Rows } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { IDEA_ART } from "#src/art/meaning.ts";
import { CodeForm } from "#src/home/CodeForm.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

/** Where a code or a link is typed: the same form as on the way in, over the page. */
export function CodeSheet({
  visible,
  onClose,
}: Readonly<{ visible: boolean; onClose: () => void }>) {
  const { t } = useI18n();
  // The card a code leads to opens over this page: whoever comes back from it finds the page, not the form again.
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused && visible) onClose();
  }, [focused, visible, onClose]);
  return (
    <Sheet visible={visible} title={t("trail.passport")} onClose={onClose}>
      <CodeForm />
    </Sheet>
  );
}

/** The way into another event for whoever cannot scan its code. */
export function CodeRow() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Rows>
        <Row art={IDEA_ART.invitation} title={t("home.codeLabel")} onPress={() => setOpen(true)} />
      </Rows>
      <CodeSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
