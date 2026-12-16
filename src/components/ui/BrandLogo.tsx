/**
 * Clean-room geometric brand emblem and two-line RailLine lockup.
 */
export function BrandLogo({ showTagline = false }: { showTagline?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <svg
        width="40"
        height="40"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="18" fill="currentColor" className="text-accent" />
        <path
          d="M11 26L16 10H22L27 26"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M13 21H25" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M14.5 16H23.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="19" cy="10" r="2" fill="white" />
      </svg>
      <span className="flex flex-col leading-tight">
        <span className="text-base font-bold tracking-tight text-warning">
          RailLine
        </span>
        <span className="text-xs font-semibold text-warning">
          E-Ticketing
        </span>
        {showTagline && (
          <span className="text-[11px] font-semibold text-accent">
            নিরাপদ . আরামদায়ক . সাশ্রয়ী
          </span>
        )}
      </span>
    </span>
  );
}
