const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import AppNav from '@/components/nav/AppNav';
import OpportunitySnapshot from '@/components/dashboard/OpportunitySnapshot';
import FundingRateBoard from '@/components/dashboard/FundingRateBoard';
import PerformanceSummary from '@/components/dashboard/PerformanceSummary';

export default function Dashboard() {
  const [scan, setScan] = useState(null);
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [scanRes, tradesRes] = await Promise.allSettled([
      db.functions.invoke('scanFundingArb', {}),
      db.entities.AtomicTransaction.list({ sort: '-created_date', limit: 50 }),
    ]);

    if (scanRes.status === 'fulfilled') {
      setScan(scanRes.value.data);
      setError(null);
    } else {
      const err = scanRes.reason;
      setError(err?.response?.data?.error || err?.message || 'Scan failed');
    }
    if (tradesRes.status === 'fulfilled') setTrades(tradesRes.value.items || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Overview</p>
            <h1 className="mt-1 font-heading text-2xl font-semibold tracking-tight">Dashboard</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Opportunities, funding and how recent builds have performed.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? 'mr-2 h-3.5 w-3.5 animate-spin' : 'mr-2 h-3.5 w-3.5'} />
            Refresh
          </Button>
        </div>

        <AppNav />

        {error && (
          <div className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">Could not load the latest scan</p>
              <p className="mt-0.5 text-xs opacity-80">{error}</p>
            </div>
          </div>
        )}

        {!scan && loading && (
          <div className="grid gap-4 lg:grid-cols-2">
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="h-48 animate-pulse rounded-lg border border-border bg-card" />
            ))}
          </div>
        )}

        {scan && (
          <div className="grid gap-4 lg:grid-cols-2">
            <OpportunitySnapshot scan={scan} />
            <PerformanceSummary trades={trades} />
            <FundingRateBoard scan={scan} />
          </div>
        )}
      </div>
    </div>
  );
}