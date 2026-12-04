import { Card, CardContent } from '@/components/ui/card';
import { fmtApr } from './format';

export default function ScanStats({ scan }) {
  const venues = scan?.venues || [];
  const live = venues.filter((v) => v.ok).length;
  const opportunities = scan?.opportunities || [];
  const liquid = opportunities.filter((row) => row.minVolume != null && row.minVolume >= 10000000);
  const ranked = liquid.length > 0 ? liquid : opportunities;
  const best = ranked[0];
  const quick = ranked.filter((row) => row.breakEvenHours != null && row.breakEvenHours <= 24).length;

  const stats = [
    { label: 'Venues live', value: `${live}/${venues.length}`, hint: 'reachable from server' },
    { label: 'Assets compared', value: scan?.totalAssets ?? '—', hint: 'listed on 2+ venues' },
    {
      label: 'Best liquid spread',
      value: best ? fmtApr(best.spreadApr) : '—',
      hint: best ? `${best.base} · ≥$10M on both legs` : 'annualized',
    },
    { label: 'Break-even under 24h', value: quick, hint: 'liquid pairs clearing fees fast' },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((stat) => (
        <Card key={stat.label} className="border-border bg-card">
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{stat.label}</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-foreground">{stat.value}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{stat.hint}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}