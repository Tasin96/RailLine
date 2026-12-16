"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

export interface ModalProps {
  open: boolean;
  onClose?: () => void;
  title: string;
  variant?: "dialog" | "bottom-sheet";
  dismissible?: boolean;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Accessible modal dialog and bottom-sheet component supporting Escape key closing.
 */
export function Modal({
  open,
  onClose,
  title,
  variant = "dialog",
  dismissible = true,
  maxWidthClass = "max-w-lg",
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open || !dismissible || !onClose) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, dismissible, onClose]);

  if (!open) return null;

  const isSheet = variant === "bottom-sheet";

  return (
    <div
      className={[
        "fixed inset-0 z-50 flex bg-text/60 backdrop-blur-[1px]",
        isSheet ? "items-end justify-center p-0 sm:p-4" : "items-center justify-center p-4",
      ].join(" ")}
      onClick={() => {
        if (dismissible && onClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={[
          "relative w-full bg-bg text-text shadow-pop border border-border overflow-hidden",
          isSheet
            ? "max-w-5xl rounded-t-lg sm:rounded-lg max-h-[85vh] overflow-y-auto p-6 sm:p-8"
            : `${maxWidthClass} rounded-lg max-h-[90vh] overflow-y-auto p-6`,
        ].join(" ")}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-text">{title}</h2>
          {dismissible && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="rounded-sm p-1.5 text-text-muted hover:bg-surface-alt hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
