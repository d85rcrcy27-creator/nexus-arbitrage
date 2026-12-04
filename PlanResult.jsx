import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { fmtApr, fmtUsd } from '@/components/carry/format';

const money = (value) => (value == null ? '—' : `$${value.toFixed(2)}`);

export default function PlanResult({ plan }) {
  const rows = [
    { label: 'Buy on', value: plan.buy.venue, hint: `$${plan.buy.price.toFixed(4)}` },
    { label: 'Sell on', value: plan.sell.venue, hint: `$${plan.sell.price.toFixed(4)}` },
    { label: 'Gross edge', value: fmtApr(plan.grossEdgePct), hint: money(plan.grossProfitUsd) },
    { label: 'Swap fees', value: money(plan.swapFeesUsd), hint: 'both legs, taker' },
    {
      label: 'Loan premium',
      value: money(plan.loan?.feeUsd),
      hint: `${plan.loan?.premiumBps ?? 0} bps of notional, from proceeds`,
    },
    {
      label: 'Gas',
      value: money(plan.gasUsd),
      hint: `${plan.gas.units.toLocaleString()} units @ ${plan.chain.gasPriceGwei ?? '—'} gwei`,
    },
    { label: 'Net profit', value: money(plan.netProfitUsd), hint: 'after swaps, premium and gas' },
  ];

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {plan.asset} on {plan.chain.label}
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold">
              {money(plan.netProfitUsd)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              on {fmtUsd(plan.notionalUsd)} notional
            </p>
          </div>
          <Badge
            variant="outline"
            className={
              plan.profitable
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
            }
          >
            {plan.profitable ? 'clears floor' : 'would revert'}
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {rows.map((row) => (
            <div key={row.label} className="rounded-lg border border-border p-2">
              <p className="text-[11px] text-muted-foreground">{row.label}</p>
              <p className="font-mono text-sm capitalize">{row.value}</p>
              <p className="text-[10px] text-muted-foreground">{row.hint}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 text-[11px]">
          <div className="rounded-lg border border-border p-2">
            <p className="text-muted-foreground">Reverts below</p>
            <p className="font-mono text-sm">{money(plan.revertBelowUsd)}</p>
            <p className="text-[10px] text-muted-foreground">your floor plus gas</p>
          </div>
          <div className="rounded-lg border border-border p-2">
            <p className="text-muted-foreground">Profit share {plan.fee.bps} bps</p>
            <p className="font-mono text-sm">{money(plan.fee.shareUsd)}</p>
            <p className="text-[10px] text-muted-foreground">
              you keep {money(plan.fee.payoutUsd)}
            </p>
          </div>
        </div>

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {plan.gasCoverage?.multiple == null
            ? 'Gas cost is unknown, so profitability is unconfirmed.'
            : `Profit covers gas ${plan.gasCoverage.multiple}x over.`}{' '}
          The loan repays itself, its premium and both swaps out of the proceeds, but gas is
          charged to the sending wallet in {plan.gasCoverage?.native ?? 'native coin'} before
          execution starts, so that balance has to be there.
        </p>

        {plan.warnings?.length > 0 && (
          <ul className="space-y-1 text-[11px] leading-relaxed text-amber-300">
            {plan.warnings.map((warning) => (
              <li key={warning}>· {warning}</li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}