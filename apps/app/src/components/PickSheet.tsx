import { useState } from "react";
import { Field } from "#src/components/Controls.tsx";
import { findsName } from "#src/components/finds-name.ts";
import { Row, Rows } from "#src/components/Row.tsx";
import { Sheet } from "#src/components/Sheet.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

export type Pick<Id> = Readonly<{
  id: Id;
  label: string;
  /** Its name in the other language: somebody may look for that one. */
  also?: string;
}>;

type Props<Id> = Readonly<{
  visible: boolean;
  /** What is chosen: "Your city", "Which event?". */
  title: string;
  choices: readonly Pick<Id>[];
  chosen: Id | undefined;
  /** For a list longer than a screen: a field that makes it shorter. */
  search?: boolean;
  onChoose: (id: Id) => void;
  onClose: () => void;
}>;

/** One out of a list, behind the row that shows which one it is. A tap chooses it and closes the list. */
export function PickSheet<Id extends string | null>({
  visible,
  title,
  choices,
  chosen,
  search = false,
  onChoose,
  onClose,
}: Props<Id>) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  const found = choices.filter(({ label, also = "" }) => findsName(typed, [label, also]));
  const close = () => {
    setTyped("");
    onClose();
  };
  return (
    <Sheet visible={visible} title={title} page={search} onClose={close}>
      {search ? (
        <Field
          label={t("me.search")}
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
      ) : null}
      {found.length === 0 ? (
        <StateView size="section" pose="search" title={t("me.nothingFound")} />
      ) : (
        <Rows>
          {found.map(({ id, label }) => (
            <Row
              key={id ?? "none"}
              low
              chooses
              title={label}
              selected={id === chosen}
              onPress={() => {
                onChoose(id);
                close();
              }}
            />
          ))}
        </Rows>
      )}
    </Sheet>
  );
}
