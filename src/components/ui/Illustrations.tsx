const MINI_BADGES = [
  "bKash",
  "Nagad",
  "Rocket",
  "Upay",
  "tap",
  "VISA",
  "Master",
  "AMEX",
  "Nexus",
];

/**
 * Clean-room scenic railway hero banner matching the reference card proportions.
 */
export function HeroTrainBanner() {
  return (
    <div className="relative flex min-h-[295px] flex-col justify-between overflow-hidden rounded-xl border border-border bg-gradient-to-br from-accent-soft via-surface-alt to-accent-soft p-6 shadow-card">
      <div className="ml-auto max-w-[270px] text-right space-y-3 z-10">
        <p className="text-lg font-medium leading-snug text-text">
          Easy <strong className="font-bold text-accent">purchase</strong> of{" "}
          <strong className="font-bold text-accent">tickets</strong> using online payment method
        </p>
        <div className="flex flex-wrap justify-end gap-1.5">
          {MINI_BADGES.map((b) => (
            <span
              key={b}
              className="rounded-sm bg-bg/90 px-1.5 py-0.5 text-[10px] font-bold text-text border border-border/70"
            >
              {b}
            </span>
          ))}
        </div>
      </div>

      <svg
        viewBox="0 0 540 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="mt-2 w-full h-44 object-cover"
      >
        <path
          d="M0 155 Q 190 120 540 165 L 540 200 L 0 200 Z"
          fill="var(--color-accent)"
          fillOpacity="0.18"
        />
        <path
          d="M0 175 Q 240 135 540 190"
          stroke="var(--color-border-input)"
          strokeWidth="3"
        />
        <g transform="rotate(-12 180 140)">
          <rect x="20" y="65" width="380" height="62" rx="14" fill="var(--color-accent)" />
          <path d="M400 72L450 92C458 96 462 106 462 127H400V72Z" fill="var(--color-accent-hover)" />
          <rect x="44" y="80" width="46" height="24" rx="4" fill="var(--color-accent-soft)" />
          <rect x="104" y="80" width="46" height="24" rx="4" fill="var(--color-accent-soft)" />
          <rect x="164" y="80" width="46" height="24" rx="4" fill="var(--color-accent-soft)" />
          <rect x="224" y="80" width="46" height="24" rx="4" fill="var(--color-accent-soft)" />
          <rect x="284" y="80" width="46" height="24" rx="4" fill="var(--color-accent-soft)" />
          <rect x="344" y="80" width="42" height="24" rx="4" fill="var(--color-accent-soft)" />
          <rect x="20" y="110" width="442" height="7" fill="var(--color-warning)" />
          <circle cx="80" cy="134" r="9" fill="var(--color-text)" />
          <circle cx="140" cy="134" r="9" fill="var(--color-text)" />
          <circle cx="290" cy="134" r="9" fill="var(--color-text)" />
          <circle cx="350" cy="134" r="9" fill="var(--color-text)" />
          <circle cx="425" cy="134" r="9" fill="var(--color-text)" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Clean-room step illustrations matching the 3 borderless columns (Search, Select, Pay).
 */
export function StepSearchIllustration() {
  return (
    <svg viewBox="0 0 180 140" className="mx-auto h-36 w-44" fill="none" aria-hidden="true">
      <circle cx="95" cy="70" r="54" fill="var(--color-surface-alt)" />
      <rect x="64" y="22" width="66" height="102" rx="10" fill="var(--color-text)" />
      <rect x="70" y="30" width="54" height="84" rx="6" fill="var(--color-bg)" />
      <rect x="76" y="40" width="42" height="26" rx="4" fill="var(--color-accent-soft)" />
      <rect x="76" y="74" width="42" height="10" rx="3" fill="var(--color-border)" />
      <rect x="76" y="90" width="42" height="14" rx="4" fill="var(--color-accent)" />
      <circle cx="48" cy="60" r="10" fill="var(--color-warning)" />
      <path d="M38 118C38 96 42 82 54 82C62 82 66 94 64 118Z" fill="var(--color-accent)" />
    </svg>
  );
}

export function StepSelectIllustration() {
  return (
    <svg viewBox="0 0 180 140" className="mx-auto h-36 w-44" fill="none" aria-hidden="true">
      <circle cx="90" cy="70" r="54" fill="var(--color-surface-alt)" />
      <rect x="54" y="22" width="72" height="102" rx="10" fill="var(--color-bg)" stroke="var(--color-border)" strokeWidth="2" />
      <rect x="66" y="36" width="20" height="16" rx="3" fill="var(--color-accent)" />
      <rect x="92" y="36" width="20" height="16" rx="3" fill="var(--color-border)" />
      <rect x="66" y="58" width="20" height="16" rx="3" fill="var(--color-accent-soft)" />
      <rect x="92" y="58" width="20" height="16" rx="3" fill="var(--color-accent)" />
      <rect x="66" y="80" width="20" height="16" rx="3" fill="var(--color-border)" />
      <rect x="92" y="80" width="20" height="16" rx="3" fill="var(--color-accent-soft)" />
      <rect x="64" y="104" width="52" height="10" rx="5" fill="var(--color-accent)" />
    </svg>
  );
}

export function StepPayIllustration() {
  return (
    <svg viewBox="0 0 180 140" className="mx-auto h-36 w-44" fill="none" aria-hidden="true">
      <circle cx="90" cy="70" r="54" fill="var(--color-surface-alt)" />
      <rect x="34" y="42" width="50" height="32" rx="5" fill="var(--color-danger)" />
      <rect x="34" y="50" width="50" height="7" fill="var(--color-text)" />
      <rect x="74" y="24" width="60" height="96" rx="10" fill="var(--color-text)" />
      <rect x="80" y="32" width="48" height="78" rx="6" fill="var(--color-bg)" />
      <circle cx="104" cy="64" r="14" fill="var(--color-accent)" />
      <path d="M98 64L102 68L111 59" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="88" y="88" width="32" height="8" rx="4" fill="var(--color-warning)" />
    </svg>
  );
}

/**
 * Large circular organic illustration flanking "Instructions to Purchase Tickets".
 */
export function PurchaseTravelerIllustration() {
  return (
    <svg viewBox="0 0 360 360" className="mx-auto w-full max-w-[340px]" fill="none" aria-hidden="true">
      <path
        d="M52 175C42 96 105 32 184 36C272 40 328 106 320 192C312 276 244 330 162 322C84 314 60 250 52 175Z"
        fill="var(--color-surface-alt)"
      />
      <rect x="110" y="88" width="144" height="170" rx="12" fill="var(--color-bg)" stroke="var(--color-border)" strokeWidth="2" />
      <rect x="128" y="108" width="108" height="58" rx="6" fill="var(--color-accent-soft)" />
      <circle cx="152" cy="134" r="14" fill="var(--color-accent)" />
      <rect x="174" y="124" width="48" height="8" rx="4" fill="var(--color-accent)" />
      <rect x="174" y="138" width="36" height="6" rx="3" fill="var(--color-border-input)" />
      <rect x="128" y="182" width="108" height="12" rx="4" fill="var(--color-border)" />
      <rect x="128" y="204" width="76" height="12" rx="4" fill="var(--color-border)" />
      <rect x="128" y="226" width="108" height="16" rx="6" fill="var(--color-accent)" />
      {/* Stylized passenger silhouette */}
      <circle cx="88" cy="164" r="16" fill="var(--color-warning)" />
      <path d="M68 258C68 214 74 188 88 188C104 188 110 214 110 258Z" fill="var(--color-text)" />
      <rect x="268" y="210" width="28" height="48" rx="6" fill="var(--color-accent)" />
      <path d="M268 220H296" stroke="var(--color-warning)" strokeWidth="4" />
    </svg>
  );
}

/**
 * Split-screen stylized locomotive graphic for the right side of /login.
 */
export function LoginLocomotiveBackdrop() {
  return (
    <svg
      viewBox="0 0 420 280"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="pointer-events-none select-none w-full max-w-md opacity-90"
    >
      <ellipse cx="230" cy="150" rx="160" ry="110" fill="var(--color-accent)" fillOpacity="0.10" />
      <path d="M40 246L410 246" stroke="var(--color-border-input)" strokeWidth="4" />
      <rect x="120" y="74" width="240" height="145" rx="18" fill="var(--color-accent)" />
      <rect x="142" y="96" width="84" height="46" rx="8" fill="var(--color-accent-soft)" />
      <rect x="244" y="96" width="84" height="46" rx="8" fill="var(--color-accent-soft)" />
      <rect x="120" y="154" width="240" height="16" fill="var(--color-warning)" />
      <rect x="120" y="205" width="240" height="22" rx="6" fill="var(--color-danger)" />
      <circle cx="170" cy="236" r="14" fill="var(--color-text)" />
      <circle cx="230" cy="236" r="14" fill="var(--color-text)" />
      <circle cx="300" cy="236" r="14" fill="var(--color-text)" />
      <circle cx="235" cy="48" r="12" fill="var(--color-bg)" stroke="var(--color-border-input)" strokeWidth="2" />
    </svg>
  );
}

/**
 * Clean-room schedule kiosk graphic for /train-information empty state.
 */
export function TrainScheduleEmptyIllustration() {
  return (
    <svg viewBox="0 0 220 180" className="mx-auto h-44 w-52" fill="none" aria-hidden="true">
      <circle cx="110" cy="92" r="70" fill="var(--color-accent-soft)" />
      <rect x="64" y="34" width="112" height="84" rx="10" fill="var(--color-bg)" stroke="var(--color-border)" strokeWidth="2" />
      <rect x="74" y="44" width="32" height="32" rx="6" fill="var(--color-accent)" />
      <rect x="114" y="48" width="50" height="8" rx="4" fill="var(--color-border-input)" />
      <rect x="114" y="64" width="38" height="8" rx="4" fill="var(--color-border)" />
      <rect x="74" y="88" width="90" height="10" rx="4" fill="var(--color-surface-alt)" />
      <rect x="74" y="104" width="70" height="8" rx="4" fill="var(--color-surface-alt)" />
      <circle cx="52" cy="96" r="12" fill="var(--color-warning)" />
      <path d="M38 156C38 124 44 112 54 112C64 112 70 126 70 156Z" fill="var(--color-accent)" />
    </svg>
  );
}

/**
 * Clean-room NID verification graphic for /register.
 */
export function VerifyNidIllustration() {
  return (
    <svg viewBox="0 0 180 140" className="mx-auto h-32 w-40" fill="none" aria-hidden="true">
      <circle cx="90" cy="70" r="56" fill="var(--color-accent-soft)" />
      <rect x="52" y="24" width="76" height="96" rx="10" fill="var(--color-bg)" stroke="var(--color-border-input)" strokeWidth="2" />
      <circle cx="76" cy="52" r="11" fill="var(--color-accent)" />
      <rect x="94" y="44" width="24" height="6" rx="3" fill="var(--color-border-input)" />
      <rect x="94" y="54" width="18" height="6" rx="3" fill="var(--color-border)" />
      <rect x="64" y="76" width="52" height="8" rx="4" fill="var(--color-accent-soft)" />
      <rect x="64" y="92" width="52" height="10" rx="4" fill="var(--color-accent)" />
    </svg>
  );
}
