// Wordmark only until the real VerSolutions logo file arrives (a placeholder mark read as unfinished).
export function VerSolutionsLogo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center ${className}`}>
      <span className="font-heading text-[19px] font-extrabold tracking-[-0.03em]">VerSolutions</span>
    </span>
  );
}

export function FitOpsMarkReversed({ size = 26 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/fitops-mark-reversed.svg" alt="" width={size} height={size} aria-hidden="true" />;
}

export function FitOpsWordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-heading tracking-[-0.035em] ${className}`}>
      <span className="font-extrabold">Fit</span>
      <span className="font-medium">Ops</span>
    </span>
  );
}
