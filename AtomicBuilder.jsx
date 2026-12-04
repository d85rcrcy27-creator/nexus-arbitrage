const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';

import AutoRunPanel from '@/components/builder/AutoRunPanel';
import AutoHuntPanel from '@/components/builder/AutoHuntPanel';
import DexRoutePanel from '@/components/builder/DexRoutePanel';
import PricingStrip from '@/components/builder/PricingStrip';

const money = (value) =>
  value == null ? '—' : '$' + Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function AtomicBuilder() {
  const [scan, setScan] = useState(null);
  const [scanError, setScanError] = useState(null);

  useEffect(() => {
    let active = true;
    db.functions
      .invoke('scanFundingArb', {})
      .then((res) => {
        if (active) setScan(res.data);
      })
      .catch((err) => {
        if (active) setScanError(err?.response?.data?.error || err?.message || 'Scan failed');
      });
    return () => { active = false; };
  }, []);

  const rows = scan?.opportunities || [];

  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <div className="border-b border-border pb-5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to scanner
          </Link>
          <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
            Strategy and route builder
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Funding rates, exchange mark prices and cross-venue spreads are discovery observations
            only. They are never converted into router calldata or passed to an on-chain executor.
            The only on-chain plan path is the live DEX round trip below: both legs are quoted,
            the first leg is simulated, and the plan is rejected unless balance, allowance, gas,
            route and net-profit checks pass. Nothing here signs or submits a transaction.
          </p>
        </div>

        {scanError && (
          <div className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">Could not load funding observations</p>
              <p className="mt-0.5 text-xs opacity-80">{scanError}</p>
            </div>
          </div>
        )}

        {!scan && !scanError && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading exchange observations
          </div>
        )}

        <PricingStrip />
        <AutoRunPanel />
        <AutoHuntPanel />
        <DexRoutePanel />

        <section className="space-y-3 rounded-lg border border-border bg-card p-4">
          <div>
            <h2 className="text-sm font-semibold">Funding and exchange observations</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Research data only. These values cannot create a DEX transaction, an executable
              route, or a trade plan. Centralized exchange execution remains disabled until
              authenticated order adapters and prefunded balances are configured.
            </p>
          </div>
          {scan && rows.length === 0 && (
            <p className="text-xs text-muted-foreground">No funding dislocations met the discovery filters in this scan.</p>
          )}
          <div className="grid gap-2 md:grid-cols-2">
            {rows.slice(0, 24).map((row) => (
              <div key={row.base} className="rounded-md border border-border/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{row.base}</span>
                  <span className="font-mono text-xs">{Number(row.spreadApr || 0).toFixed(3)}% APR spread</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-3 text-[11px]">
                  <div>
                    <p className="text-muted-foreground">Higher funding observation</p>
                    <p>{row.short?.venue || '—'} · {(Number(row.short?.rate || 0) * 100).toFixed(5)}%</p>
                    <p className="text-muted-foreground">Mark {money(row.short?.markPrice)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Lower funding observation</p>
                    <p>{row.long?.venue || '—'} · {(Number(row.long?.rate || 0) * 100).toFixed(5)}%</p>
                    <p className="text-muted-foreground">Mark {money(row.long?.markPrice)}</p>
                  </div>
                </div>
                <p className="mt-2 text-[10px] text-muted-foreground">Observation only · no executable calldata</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}