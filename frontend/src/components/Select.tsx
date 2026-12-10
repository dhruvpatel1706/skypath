import { useId, useState, type KeyboardEvent } from "react";
import { menuClass } from "./field";
import { CheckIcon, ChevronDownIcon } from "./icons";

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
}

// A styled replacement for <select>, built on the ARIA select-only combobox
// pattern. Focus stays on the trigger and aria-activedescendant tracks the
// highlighted option, so it works the same from the keyboard and a screen reader.
export function Select<T extends string>({ label, value, options, onChange }: Props<T>) {
  const id = useId();
  const labelId = `${id}-label`;
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const last = options.length - 1;

  function show() {
    setActiveIndex(Math.max(selectedIndex, 0));
    setOpen(true);
  }

  function choose(index: number) {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    setOpen(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const { key } = event;
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (open) choose(activeIndex);
      else show();
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      if (!open) show();
      else setActiveIndex((index) => clamp(index + (key === "ArrowDown" ? 1 : -1), last));
    } else if (open && (key === "Home" || key === "End")) {
      event.preventDefault();
      setActiveIndex(key === "Home" ? 0 : last);
    } else if (open && key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="relative flex items-center gap-2 text-sm">
      <span id={labelId} className="text-muted">
        {label}
      </span>
      <div
        role="combobox"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={labelId}
        aria-activedescendant={open ? `${id}-${activeIndex}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={handleKeyDown}
        onBlur={() => setOpen(false)}
        className="flex h-9 cursor-default items-center gap-1.5 rounded-full bg-surface pr-3 pl-4 font-medium transition-colors duration-150 select-none hover:bg-fill-strong"
      >
        {options[selectedIndex]?.label}
        <ChevronDownIcon
          className={`text-muted transition-transform duration-150 ${open ? "rotate-180" : ""}`}
        />
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-labelledby={labelId}
        hidden={!open}
        onMouseDown={(event) => event.preventDefault()}
        className={`${menuClass} top-full right-0 mt-1.5 min-w-52`}
      >
        {options.map((option, index) => (
          <li
            key={option.value}
            id={`${id}-${index}`}
            role="option"
            aria-selected={index === selectedIndex}
            onClick={() => choose(index)}
            onMouseMove={() => setActiveIndex(index)}
            className={`flex cursor-default items-center gap-2 rounded-lg py-1.5 pr-4 pl-2 ${
              index === activeIndex ? "bg-fill" : ""
            }`}
          >
            <CheckIcon className={`text-link ${index === selectedIndex ? "" : "invisible"}`} />
            {option.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function clamp(index: number, last: number): number {
  return Math.min(Math.max(index, 0), last);
}
