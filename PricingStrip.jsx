const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useEffect, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Receipt } from 'lucide-react';

const money = (value) =>
  value == null ? '—' : '$' + Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function PricingStrip() {
  const [state, setState] = useState(null);

  useEffect(() => {
    let active = true;
    db.functions
      .invoke('builderFee', { action: 'status' })
      .then((res) => { if (active) setState(res.data || null); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const pricing = state?.pricing;
  const connected = state?.configured === true;

  const rows = [
    {
      label: 'Per verified build',
      value: money(pricing?.buildUsageUsd),
      hint: 'charged when a route plan is recorded',
    },
    {
      label: 'On realized profit',
      value: pricing?.profitShareBps == null ? '—' : `${pricing.profitShareBps} bps`,
      hint: 'only after a receipt-verified confirmation',
    },
  ];

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold">What the builder charges</h2>
        </div>
        <Badge variant="outline" className={connected ? 'border-emerald-500/40 text-emerald-400' : 'border-amber-500/40 text-amber-400'}>
          {connected ? 'Strike connected' : 'Strike not connected'}
        </Badge>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {rows.map((row) => (
          <div key={row.label} className="rounded-md border border-border/70 p-3">
            <p className="text-[11px] text-muted-foreground">{row.label}</p>
            <p className="font-mono text-sm">{row.value}</p>
            <p className="text-[10px] text-muted-foreground">{row.hint}</p>
          </div>
        ))}
        <div className="rounded-md border border-border/70 p-3">
          <p className="text-[11px] text-muted-foreground">Collected through</p>
          <p className="text-sm">Strike invoice</p>
          <p className="text-[10px] text-muted-foreground">you pay the invoice; nothing is debited here</p>
        </div>
      </div>

      {!connected && state?.detail && (
        <p className="mt-3 text-[11px] leading-relaxed text-amber-300">{state.detail}</p>
      )}
    </section>
  );
}