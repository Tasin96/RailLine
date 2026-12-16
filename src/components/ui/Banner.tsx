import React from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";

export type BannerVariant = "info" | "warning" | "danger" | "success";

export interface BannerProps {
  variant?: BannerVariant;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

const STYLES: Record<BannerVariant, { box: string; icon: React.ReactNode }> = {
  info: {
    box: "bg-accent-soft text-accent border-accent/25",
    icon: <Info className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />,
  },
  warning: {
    box: "bg-warning-soft text-warning border-warning/25",
    icon: <TriangleAlert className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />,
  },
  danger: {
    box: "bg-danger-soft text-danger border-danger/25",
    icon: <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />,
  },
  success: {
    box: "bg-success-soft text-success border-success/25",
    icon: <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />,
  },
};

/**
 * Semantic feedback banner for notices, alerts, and validation errors.
 */
export function Banner({ variant = "info", title, children, className = "" }: BannerProps) {
  const style = STYLES[variant];
  const role = variant === "danger" ? "alert" : "status";

  return (
    <div
      role={role}
      className={`flex items-start gap-3 rounded-md border p-4 text-sm ${style.box} ${className}`}
    >
      {style.icon}
      <div className="space-y-1 leading-relaxed">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
