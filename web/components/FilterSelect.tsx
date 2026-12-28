"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon } from "@/components/Icons";

export interface FilterSelectOption<T extends string> {
  value: T;
  label: string;
}

export default function FilterSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  prefix,
  compact = false,
  className = "",
  align = "left",
}: {
  value: T;
  options: ReadonlyArray<FilterSelectOption<T>>;
  onChange: (value: T) => void;
  ariaLabel: string;
  prefix?: string;
  compact?: boolean;
  className?: string;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] text-xs text-[var(--ink-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] focus:border-teal-700 focus:outline-none dark:focus:border-teal-400 cursor-pointer ${
          compact ? "h-7 px-2" : "h-8 px-2.5"
        }`}
      >
        <span className="truncate font-medium">
          {prefix && (
            <span className="mr-1 font-normal text-[var(--ink-muted)]">
              {prefix}
            </span>
          )}
          {selected?.label}
        </span>
        <ChevronDownIcon
          size={compact ? 12 : 14}
          className={`shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute top-full z-40 mt-1 max-h-64 min-w-full w-max overflow-y-auto rounded-lg border border-[var(--border-default)] bg-[var(--surface-card)] p-1 shadow-[0_6px_18px_rgba(15,23,42,0.10)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)] ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-[4px] px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                    isSelected
                      ? "bg-teal-700/10 font-medium text-teal-900 dark:bg-teal-400/15 dark:text-teal-200"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <span className="whitespace-nowrap">{opt.label}</span>
                  <span className="inline-flex w-3.5 shrink-0 items-center justify-center text-teal-700 dark:text-teal-300">
                    {isSelected && <CheckIcon size={13} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
