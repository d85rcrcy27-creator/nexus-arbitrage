import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const money = (value) => (value == null ? '0' : String(value));

export default function ContractPanel({ plan }) {
  const [copied, setCopied] = useState(null);

  const params = [
    ['pool', 'Aave V3 pool address on ' + plan.chain.label],
    ['asset', 'borrowed asset (e.g. USDC)'],
    ['amount', `${plan.notionalUsd.toLocaleString()} units`],
    ['minProfit', money(plan.revertBelowUsd)],
    ['feeBps', String(plan.fee.bps)],
    ['initiator', plan.wallet || 'your wallet'],
  ];

  const call = `run(
  asset,
  ${Math.round(plan.notionalUsd)}e6,
  buyRoute,   // ${plan.buy.venue} @ $${plan.buy.price}
  sellRoute,  // ${plan.sell.venue} @ $${plan.sell.price}
  ${money(plan.revertBelowUsd)}e6
)`;

  const copy = async (key, text) => {
    await navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-3 p-4">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Executor parameters
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Deploy AtomicArbExecutor once per chain, then call it from your wallet. This app never
            signs or sends anything.
          </p>
        </div>

        <dl className="space-y-1 text-[11px]">
          {params.map(([key, value]) => (
            <div key={key} className="flex items-start justify-between gap-3 border-b border-border/60 py-1">
              <dt className="font-mono text-muted-foreground">{key}</dt>
              <dd className="text-right font-mono text-foreground">{value}</dd>
            </div>
          ))}
        </dl>

        <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono text-[11px] leading-relaxed text-foreground">
          {call}
        </pre>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => copy('call', call)}>
            {copied === 'call' ? <Check className="mr-2 h-3.5 w-3.5" /> : <Copy className="mr-2 h-3.5 w-3.5" />}
            Copy call
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => copy('plan', JSON.stringify(plan, null, 2))}
          >
            {copied === 'plan' ? <Check className="mr-2 h-3.5 w-3.5" /> : <Copy className="mr-2 h-3.5 w-3.5" />}
            Copy plan JSON
          </Button>
        </div>

        <p className="text-[10px] leading-relaxed text-muted-foreground">
          Gas is native coin from the sending wallet; a flash loan cannot pay it. The borrowed
          capital covers both legs and the loan premium, and the call reverts before settlement if
          profit misses the floor, so the worst case is the gas of a reverted block.
        </p>
      </CardContent>
    </Card>
  );
}