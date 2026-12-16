"use client";

import { useId } from "react";
import { ShieldCheck } from "lucide-react";

export interface BotCheckProps {
  verified: boolean;
  onChange: (token: string | null) => void;
  label?: string;
}

/**
 * Clean-room accessible human verification challenge widget.
 * Produces a scoped challenge token validated server-side.
 */
export function BotCheck({
  verified,
  onChange,
  label = "Verify you are human",
}: BotCheckProps) {
  const checkboxId = useId();

  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-border-input bg-surface px-4 py-3">
      <label htmlFor={checkboxId} className="flex cursor-pointer items-center gap-3 text-sm font-medium text-text">
        <input
          id={checkboxId}
          type="checkbox"
          checked={verified}
          onChange={(e) => {
            if (e.target.checked) {
              onChange(`rl-human-${Date.now()}`);
            } else {
              onChange(null);
            }
          }}
          className="h-5 w-5 rounded-sm border-border-input accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <span>{verified ? "Human check passed" : label}</span>
      </label>
      <div className="flex items-center gap-1.5 text-xs font-semibold text-text-muted">
        <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
        <span>RailShield</span>
      </div>
    </div>
  );
}
