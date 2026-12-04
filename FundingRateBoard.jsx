import { Card, CardContent } from '@/components/ui/card';
import { fmtApr, fmtRate } from '@/components/carry/format';

export default function FundingRateBoard({ scan }) {
  if (!scan) return null;

  const legs = [];
  for (const row of scan.opportunities || []) {
    for (const leg of row.legs || []) {
      const [venue, apr, rate, intervalHours, , assumed] = leg;
      legs.push({ base: row.base, venue, apr, rate, intervalHours, assumed: assumed === 1 });
    }
  }
  legs.sort((a, b) => Math.abs(b.apr) - Math.abs(a.apr));
  const top = legs.slice(0, 8);

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-3 p-4">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Live funding rates
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Highest absolute APR legs in the current snapshot
          </p>
        </div>

        <div className="space-y-1">
          {top.map((leg) => (
            <div
              key={`${leg.base}-${leg.venue}`}
              className="flex items-center justify-between gap-2 border-b border-border/60 pb-1 text-xs last:border-0 last:pb-0"
            >
              <span className="w-14 font-mono font-medium">{leg.base}</span>
              <span className="flex-1 truncate text-[11px] text-muted-foreground">
                {leg.venue} · {leg.intervalHours}h
                {leg.assumed ? ' (assumed)' : ''}
              </span>
              <span className="w-20 text-right font-mono text-[11px] text-muted-foreground">
                {fmtRate(leg.rate)}
              </span>
              <span
                className={
                  leg.apr >= 0
                    ? 'w-16 text-right font-mono text-emerald-400'
                    : 'w-16 text-right font-mono text-rose-400'
                }
              >
                {fmtApr(leg.apr)}
              </span>
            </div>
          ))}
          {top.length === 0 && (
            <p className="text-xs text-muted-foreground">No funding legs in this snapshot.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}