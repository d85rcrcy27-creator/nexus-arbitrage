const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useEffect, useState } from 'react';
import { Loader2, PlayCircle, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import AppNav from '@/components/nav/AppNav';
import StageRail from '@/components/pipeline/StageRail';
import LedgerTable from '@/components/pipeline/LedgerTable';
import ReconciliationCards from '@/components/pipeline/ReconciliationCards';
import ProjectPicker from '@/components/pipeline/ProjectPicker';

export default function Pipeline() {
  const [report, setReport] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const load = async () => {
    const [supervisor, ledgerRes] = await Promise.all([
      db.functions.invoke('agentSupervisor', { action: 'status' }),
      db.functions.invoke('nexusLedger', { action: 'list', limit: 40 }),
    ]);
    setReport(supervisor.data);
    setLedger(ledgerRes.data);
  };

  const fail = (err) => setError(err?.response?.data?.error || err?.message || 'Request failed');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await db.auth.me();
        if (active) setIsAdmin(me?.role === 'admin');
        await load();
      } catch (err) {
        if (active) fail(err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const run = async () => {
    setRunning(true);
    setError(null);
    try {
      await db.functions.invoke('agentSupervisor', { action: 'run' });
      await load();
    } catch (err) {
      fail(err);
    } finally {
      setRunning(false);
    }
  };

  const refresh = async () => {
    setError(null);
    try {
      await load();
    } catch (err) {
      fail(err);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-semibold">Pipeline</h1>
          <p className="text-xs text-muted-foreground">
            Supervisor, wallets, receipts and reconciliation across the Nexus chain.
          </p>
        </div>
        <AppNav />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={run} disabled={running || loading}>
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />}
          Run supervisor
        </Button>
        <Button size="sm" variant="outline" onClick={refresh} disabled={running || loading}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
        {report?.executionGate === 'wallet_authorization' && (
          <span className="text-xs text-amber-600">Signing gate: wallet authorization</span>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">{error}</div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Reading pipeline state
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-medium">Chain</h2>
            {report?.stages ? (
              <StageRail stages={report.stages} />
            ) : (
              <p className="text-xs text-muted-foreground">Supervisor did not return a stage report.</p>
            )}
            <p className="mt-2 border-t border-border pt-2 text-[11px] leading-relaxed text-muted-foreground">
              {report?.note}
            </p>
          </section>

          <div className="space-y-4">
            <section className="space-y-3 rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-medium">Profit reconciliation</h2>
                <span className="text-[11px] text-muted-foreground">{ledger?.project || 'Ledger unavailable'}</span>
              </div>
              <ReconciliationCards totals={ledger?.totals} chains={ledger?.chains} />
              <ProjectPicker selected={ledger?.selected} isAdmin={isAdmin} onSelected={refresh} />
            </section>

            <section className="space-y-3 rounded-xl border border-border bg-card p-4">
              <h2 className="text-sm font-medium">Supabase receipts</h2>
              <LedgerTable receipts={ledger?.receipts} />
            </section>
          </div>
        </div>
      )}
    </div>
  );
}