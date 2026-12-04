import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const EXPLORERS = {
  ethereum: 'https://etherscan.io/tx/',
  arbitrum: 'https://arbiscan.io/tx/',
  base: 'https://basescan.org/tx/',
  polygon: 'https://polygonscan.com/tx/',
};

const STATUS_STYLE = {
  planned: 'border-slate-500/40 bg-slate-500/10 text-slate-300',
  submitted: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
  confirmed: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  reverted: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
  failed: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
};

const money = (value) => (value == null ? '—' : `$${Number(value).toFixed(2)}`);

const when = (iso) =>
  iso
    ? new Date(iso).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

export default function TransactionTable({ rows, onEdit }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
        No builds recorded yet. Every plan you build is logged here automatically.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full min-w-[880px] text-left text-xs">
        <thead className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">When</th>
            <th className="px-3 py-2 font-medium">Asset</th>
            <th className="px-3 py-2 font-medium">Route</th>
            <th className="px-3 py-2 text-right font-medium">Notional</th>
            <th className="px-3 py-2 text-right font-medium">Gas</th>
            <th className="px-3 py-2 text-right font-medium">Planned</th>
            <th className="px-3 py-2 text-right font-medium">Realized</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 font-medium">Tx</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.id} className="transition-colors hover:bg-secondary/40">
              <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                {when(row.created_date)}
              </td>
              <td className="px-3 py-2">
                <span className="font-mono font-medium">{row.asset}</span>
                <span className="ml-1 text-[10px] uppercase text-muted-foreground">{row.chain}</span>
              </td>
              <td className="px-3 py-2 text-muted-foreground">
                {row.buy_venue} → {row.sell_venue}
              </td>
              <td className="px-3 py-2 text-right font-mono">{money(row.notional_usd)}</td>
              <td className="px-3 py-2 text-right font-mono">{money(row.gas_usd)}</td>
              <td className="px-3 py-2 text-right font-mono">{money(row.planned_profit_usd)}</td>
              <td className="px-3 py-2 text-right font-mono">
                {money(row.realized_profit_usd)}
              </td>
              <td className="px-3 py-2">
                <Badge
                  variant="outline"
                  className={STATUS_STYLE[row.status] || STATUS_STYLE.planned}
                >
                  {row.status}
                </Badge>
              </td>
              <td className="px-3 py-2">
                {row.tx_hash && EXPLORERS[row.chain] ? (
                  <a
                    href={`${EXPLORERS[row.chain]}${row.tx_hash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-400 hover:underline"
                  >
                    {row.tx_hash.slice(0, 8)}…
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
              <td className="px-3 py-2 text-right">
                <Button variant="ghost" size="sm" onClick={() => onEdit(row)}>
                  Record
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}