import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { fmtApr, fmtHours, fmtRate, fmtUsd } from './format';

function Leg({ title, leg, labels, tone }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{title}</p>
      <p className="mt-1 flex items-center gap-2">
        <Badge variant="outline" className="font-mono text-[11px]">
          {labels[leg.venue] || leg.venue}
        </Badge>
        <span className={`font-mono text-sm ${tone}`}>{fmtApr(leg.apr)}</span>
      </p>
      <dl className="mt-2 space-y-1 text-[11px] text-muted-foreground">
        <div className="flex justify-between">
          <dt>
            Rate / {leg.intervalHours}h
            {leg.intervalAssumed && <span className="ml-1 text-amber-400">*</span>}
          </dt>
          <dd className="font-mono text-foreground">{fmtRate(leg.rate)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Mark price</dt>
          <dd className="font-mono text-foreground">{leg.markPrice ?? '—'}</dd>
        </div>
        <div className="flex justify-between">
          <dt>24h volume</dt>
          <dd className="font-mono text-foreground">{fmtUsd(leg.volume24h)}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function OpportunityDetail({ row, labels, onClose }) {
  if (!row) return null;

  return (
    <Dialog open={!!row} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono text-lg">{row.base}</DialogTitle>
          <DialogDescription>
            Delta-neutral carry: short the leg paying the most funding, long the leg paying the least.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <Leg title="Short" leg={row.short} labels={labels} tone="text-emerald-400" />
          <Leg title="Long" leg={row.long} labels={labels} tone="text-rose-400" />
        </div>

        <div className="rounded-lg border border-border p-3">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Every venue quoting this asset
          </p>
          <div className="mt-2 space-y-1">
            {row.legs.map((leg) => (
              <div key={leg[0]} className="flex items-center justify-between font-mono text-xs">
                <span className="text-muted-foreground">{labels[leg[0]] || leg[0]}</span>
                <span className={leg[1] >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  {fmtApr(leg[1])}
                </span>
                <span className="text-muted-foreground">
                  {fmtRate(leg[2])} / {leg[3]}h{leg[5] ? ' *' : ''}
                </span>
                <span className="text-muted-foreground">{fmtUsd(leg[4])}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-lg border border-border p-2">
            <p className="text-[11px] text-muted-foreground">Spread APR</p>
            <p className="font-mono text-sm">{fmtApr(row.spreadApr)}</p>
          </div>
          <div className="rounded-lg border border-border p-2">
            <p className="text-[11px] text-muted-foreground">Round-trip fees</p>
            <p className="font-mono text-sm">{row.feesPct.toFixed(3)}%</p>
          </div>
          <div className="rounded-lg border border-border p-2">
            <p className="text-[11px] text-muted-foreground">Break-even</p>
            <p className="font-mono text-sm">{fmtHours(row.breakEvenHours)}</p>
          </div>
        </div>

        {row.priceDivergence != null && row.priceDivergence > 0.02 && (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-300">
            Mark prices differ by {(row.priceDivergence * 100).toFixed(1)}% between venues. Either one
            side is stale or these are not the same asset. Verify before treating this as delta-neutral.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}