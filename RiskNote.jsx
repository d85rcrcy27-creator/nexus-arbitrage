import { Info } from 'lucide-react';

export default function RiskNote({ venues }) {
  const down = (venues || []).filter((v) => !v.ok);
  const assumed = (venues || [])
    .filter((v) => v.ok && v.intervalAssumed)
    .map((v) => v.label);

  return (
    <div className="rounded-lg border border-border bg-card p-4 text-xs leading-relaxed text-muted-foreground">
      <p className="flex items-center gap-2 font-medium text-foreground">
        <Info className="h-3.5 w-3.5" />
        What this number does and does not include
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>
          Spread APR is the difference between the two legs' funding, annualized from each venue's
          own funding interval. Funding is paid per interval and can flip sign at any time.
        </li>
        <li>
          Fees assume taker on both legs, opened and closed. Slippage, withdrawal fees, and the cost
          of keeping margin on two venues are not included.
        </li>
        <li>
          Cross-venue carry is only delta-neutral if both venues track the same underlying. Margin
          calls, withdrawal pauses, and venue insolvency are real risks that no rate screen shows.
        </li>
        <li>
          Four-digit APRs come from thin books where a single small trade moves the funding rate.
          Treat anything above a few hundred percent as noise, not edge.
        </li>
        <li>
          Read-only. No keys are connected, nothing is signed, and no orders are placed from this app.
        </li>
        {assumed.length > 0 && (
          <li>
            Marked * : {assumed.join(', ')} publish a funding rate but not its interval, so 8h is
            assumed when annualizing. If their real interval differs, those APRs scale with it.
          </li>
        )}
        {down.length > 0 && (
          <li className="text-amber-400">
            Unreachable this scan: {down.map((v) => v.label).join(', ')} ({down[0].error}). Their
            rates are absent from the comparison, not zero.
          </li>
        )}
      </ul>
    </div>
  );
}