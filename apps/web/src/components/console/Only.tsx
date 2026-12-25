import type { ReactNode } from "react";
import styles from "#src/components/console/console.module.css";
import { Select } from "#src/ui/Field.tsx";

/** One choice of a filter, with a first line for all of them. */
export function Only<Value extends string>({
  label,
  all,
  options,
  value,
  choose,
}: Readonly<{
  label: string;
  all: string;
  options: readonly Readonly<{ value: Value; label: string }>[];
  value: Value | null;
  choose: (value: Value | null) => void;
}>): ReactNode {
  return (
    <Select
      aria-label={label}
      value={value ?? ""}
      onChange={(chosen) =>
        choose(options.find((option) => option.value === chosen.target.value)?.value ?? null)
      }
    >
      <option value="">{all}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </Select>
  );
}

/** The choices beside a list's filters, in one line. */
export function Choices({ children }: Readonly<{ children: ReactNode }>): ReactNode {
  return <div className={styles.choices}>{children}</div>;
}
