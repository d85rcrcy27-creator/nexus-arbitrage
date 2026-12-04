import { CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function VenueStatus({ venues }) {
  if (!venues || venues.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {venues.map((venue) => (
        <div
          key={venue.id}
          title={venue.ok ? `${venue.instruments} instruments · ${venue.latencyMs}ms` : venue.error}
          className={cn(
            'flex items-center gap-2 rounded-full border px-3 py-1 text-xs',
            venue.ok
              ? 'border-border bg-card text-foreground'
              : 'border-destructive/40 bg-destructive/10 text-destructive'
          )}
        >
          {venue.ok ? (
            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
          ) : (
            <XCircle className="h-3 w-3" />
          )}
          <span className="font-medium">{venue.label}</span>
          <span className="font-mono text-[11px] opacity-70">
            {venue.ok ? venue.instruments : venue.error}
          </span>
          {venue.ok && venue.source === 'coingecko' && (
            <span className="rounded bg-muted px-1 text-[9px] uppercase tracking-wide text-muted-foreground">
              agg
            </span>
          )}
          {venue.ok && venue.intervalAssumed && (
            <span
              className="rounded bg-amber-500/15 px-1 text-[9px] uppercase tracking-wide text-amber-300"
              title={venue.note || 'Funding interval is assumed, not published by the API'}
            >
              8h*
            </span>
          )}
        </div>
      ))}
    </div>
  );
}