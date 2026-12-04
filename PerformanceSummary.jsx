import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const money = (value) => (value == null ? '—' : `$${Number(value).toFixed(2)}`);

export default function PerformanceSummary({ trades }) {
  const rows = trades || [];
  const confirmed = rows.filter((row) => row.status === 'confirmed');
  const closed = rows.filter((row) => ['confirmed', 'reverted', 'failed'].includes(row.status));
  const realized = confirmed.reduce((sum, row) => sum + (row.realized_profit_usd ?? 0), 0);
  const planned = rows.reduce((sum, row) => sum + (row.planned_profit_usd ?? 0), 0);
  const gas = rows.reduce((sum, row) => sum + (row.gas_usd ?? 0), 0);
  const hitRate = closed.length > 0 ? (confirmed.length / closed.length) * 100 : null;

  const stats = [
    { label: 'Builds', value: String(rows.length), hint: 'most recent 50' },
    { label: 'Confirmed', value: String(confirmed.length), hint: 'settled on chain' },
    {
      label: 'Realized',
      value: money(realized),
      hint: 'confirmed builds only',
    },
    {
      label: 'Hit rate',
      value: hitRate == null ? '—' : `${hitRate.toFixed(0)}%`,
      hint: 'confirmed vs closed',
    },
  ];

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Transaction performance
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Planned {money(planned)} · gas {money(gas)}
            </p>
          </div>
          <Link
            to="/transaction-history"
            className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:underline"
          >
            History <ArrowUpRight className="h-3 w-3" />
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

        <div className="space-y-1">
          {rows.slice(0, 5).map((row) => (
            <div key={row.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono font-medium">{row.asset}</span>
              <span className="flex-1 truncate text-[11px] text-muted-foreground">
                {row.buy_venue} → {row.sell_venue}
              </span>
              <span className="font-mono text-[11px]">{money(row.planned_profit_usd)}</span>
              <Badge variant="outline" className="text-[10px]">
                {row.status}
              </Badge>
            </div>
          ))}
          {rows.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No builds yet. Every plan built on the builder page lands here.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}