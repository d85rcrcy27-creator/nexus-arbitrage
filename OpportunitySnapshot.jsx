import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { fmtApr, fmtHours } from '@/components/carry/format';

export default function OpportunitySnapshot({ scan }) {
  if (!scan) return null;

  const rows = scan.opportunities || [];
  const liquid = rows.filter((row) => (row.minVolume ?? 0) >= 10000000);
  const top = (liquid.length > 0 ? liquid : rows).slice(0, 4);
  const venues = scan.venues || [];

  const stats = [
    { label: 'Liquid pairs', value: String(liquid.length), hint: `of ${rows.length} priced` },
    {
      label: 'Best spread',
      value: top[0] ? fmtApr(top[0].spreadApr) : '—',
      hint: top[0] ? `${top[0].base}, annualised` : 'nothing clears $10M',
    },
    {
      label: 'Venues online',
      value: `${venues.filter((venue) => venue.ok).length}/${venues.length}`,
      hint: 'public APIs',
    },
    { label: 'Assets', value: String(scan.totalAssets ?? '—'), hint: 'across all venues' },
  ];

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Detected opportunities
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Snapshot{' '}
              {new Date(scan.generatedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
          >
            Scanner <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {stats.map((item) => (
            <div key={item.label} className="rounded-lg border border-border p-2">
              <p className="text-[11px] text-muted-foreground">{item.label}</p>
              <p className="font-mono text-base font-semibold">{item.value}</p>
              <p className="truncate text-[10px] text-muted-foreground">{item.hint}</p>
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          {top.map((row) => (
            <div
              key={row.base}
              className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1.5"
            >
              <span className="font-mono text-xs font-medium">{row.base}</span>
              <span className="truncate text-[11px] text-muted-foreground">
                {row.short.venue} / {row.long.venue}
              </span>
              <span className="font-mono text-xs text-emerald-400">{fmtApr(row.spreadApr)}</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {fmtHours(row.breakEvenHours)}
              </span>
            </div>
          ))}
          {top.length === 0 && (
            <p className="text-xs text-muted-foreground">No priced pairs in this snapshot.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}