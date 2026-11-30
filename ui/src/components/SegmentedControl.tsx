import { styled } from "next-yak";
import { TabSwitchStyled } from "./TabSwitch";

interface SegmentedControlOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedControlOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for assistive technology, e.g. "Period". */
  label: string;
}

/**
 * A compact single-choice switch with the `TabSwitch` look, for choices that have
 * no counts to badge (a period, a view).
 */
export const SegmentedControl = <T extends string>({ options, value, onChange, label }: SegmentedControlProps<T>) => {
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  return (
    <Group>
      <legend className="sr-only">{label}</legend>
      <Switch $numTabs={options.length}>
        {options.map((option) => {
          const isActive = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isActive}
              className={isActive ? "active entry" : "entry"}
              onClick={() => onChange(option.value)}
            >
              {option.label}
            </button>
          );
        })}
        <span
          className="multi-glider"
          style={{ left: `calc(3px + (100% - 6px) * ${activeIndex} / ${options.length})` }}
        />
      </Switch>
    </Group>
  );
};

const Group = styled.fieldset`
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
`;

const Switch = styled(TabSwitchStyled)`
  button {
    padding: 0.35rem 0.9rem;
    font-size: 0.8rem;
  }
`;
