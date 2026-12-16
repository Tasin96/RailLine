"use client";

import React, { useId, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

export interface AutocompleteOption {
  value: string;
  label: string;
  sublabel?: string;
}

export interface AutocompleteProps {
  label: string;
  placeholder?: string;
  options: AutocompleteOption[];
  value: string;
  onChange: (value: string) => void;
  onSelectOption?: (option: AutocompleteOption) => void;
  emptyText?: string;
  error?: string;
  id?: string;
}

/**
 * Accessible combobox / autocomplete input supporting keyboard navigation.
 */
export function Autocomplete({
  label,
  placeholder,
  options,
  value,
  onChange,
  onSelectOption,
  emptyText = "No matching results.",
  error,
  id,
}: AutocompleteProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listboxId = `${inputId}-listbox`;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return options.slice(0, 10);
    return options
      .filter(
        (opt) =>
          opt.label.toLowerCase().includes(q) ||
          opt.value.toLowerCase().includes(q) ||
          (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
      )
      .slice(0, 10);
  }, [options, value]);

  const handleSelect = (opt: AutocompleteOption) => {
    onChange(opt.label);
    onSelectOption?.(opt);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      handleSelect(filtered[activeIndex]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold text-text">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          value={value}
          placeholder={placeholder}
          onFocus={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            setOpen(true);
            setActiveIndex(0);
          }}
          onBlur={() => {
            blurTimer.current = setTimeout(() => setOpen(false), 140);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className={[
            "h-11 w-full rounded-sm border bg-bg pl-3 pr-9 text-sm text-text placeholder:text-text-muted",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1",
            error ? "border-danger focus-visible:ring-danger" : "border-border-input",
          ].join(" ")}
        />
        <Search className="pointer-events-none absolute right-3 h-4 w-4 text-text-muted" aria-hidden="true" />
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-[4.65rem] z-40 max-h-56 overflow-y-auto rounded-md border border-border bg-bg py-1 shadow-pop"
        >
          {filtered.length === 0 ? (
            <li role="status" className="px-3 py-2 text-sm text-text-muted">
              {emptyText}
            </li>
          ) : (
            filtered.map((opt, idx) => (
              <li
                key={opt.value}
                role="option"
                aria-selected={idx === activeIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(opt);
                }}
                className={[
                  "cursor-pointer px-3 py-2 text-sm transition-colors",
                  idx === activeIndex ? "bg-accent-soft text-accent font-medium" : "text-text hover:bg-surface-alt",
                ].join(" ")}
              >
                <div>{opt.label}</div>
                {opt.sublabel && <div className="text-xs text-text-muted">{opt.sublabel}</div>}
              </li>
            ))
          )}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
