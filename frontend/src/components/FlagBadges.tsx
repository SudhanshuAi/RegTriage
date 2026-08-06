import { flagReason } from "../lib/flagReasons";

type FlagBadgesProps = {
  flags: string[];
};

export function FlagBadges({ flags }: FlagBadgesProps) {
  if (!flags.length) {
    return <span className="text-[11px] text-muted/70">—</span>;
  }

  return (
    <div className="flex flex-wrap gap-1">
      {flags.map((flag) => (
        <span
          key={flag}
          title={flagReason(flag)}
          className="inline-flex max-w-[9.5rem] truncate rounded border border-orange-300/80 bg-flag-bg px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-flag"
        >
          {flag}
        </span>
      ))}
    </div>
  );
}
