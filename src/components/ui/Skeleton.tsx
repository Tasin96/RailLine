/**
 * Accessible skeleton loading block for async panels.
 */
export function Skeleton({ className = "h-6 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-sm bg-surface-alt ${className}`}
    />
  );
}
