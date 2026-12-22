interface LogoProps {
  /** Hide the wordmark and show only the milestone. */
  markOnly?: boolean;
  className?: string;
}

export default function Logo({ markOnly = false, className = "" }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg width="26" height="30" viewBox="4 2 24 29" aria-hidden="true" className="flex-shrink-0">
        <path d="M6 29V14a10 10 0 0 1 20 0v15z" fill="#fff" stroke="#17191b" strokeWidth="2.2" />
        <path d="M6 15v-1a10 10 0 0 1 20 0v1z" fill="#f6be00" stroke="#17191b" strokeWidth="2.2" />
        <path d="M11 20l2.5 5 2.5-5 2.5 5 2.5-5" fill="none" stroke="#17191b" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      {markOnly ? (
        <span className="sr-only">Waystone</span>
      ) : (
        <span className="text-[22px] font-extrabold tracking-[-0.035em] leading-none translate-y-[2px]">Waystone</span>
      )}
    </span>
  );
}
