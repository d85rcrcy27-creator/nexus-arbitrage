const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useCallback, useEffect, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertCircle, ExternalLink, Loader2, RefreshCw } from 'lucide-react';

const STATUS_STYLES = {
  paid: 'border-emerald-500/40 text-emerald-400',
  awaiting_payment: 'border-amber-500/40 text-amber-400',
  cancelled: 'border-border text-muted-foreground',
  failed: 'border-destructive/40 text-destructive',
};

const money = (value) =>
  value == null ? '—' : '$' + Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function FeeLedger() {
  const [fees, setFees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [configured, setConfigured] = useState(true);
  const [setupDetail, setSetupDetail] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [page, status] = await Promise.all([
        db.entities.BuilderFee.list({ sort: '-created_date', limit: 20 }),
        db.functions.invoke('builderFee', { action: 'status' }).catch(() => null),
      ]);
      setFees(page.items || []);
      setConfigured(status?.data?.configured !== false);
      setSetupDetail(status?.data?.detail || null);
      setError(null);
    } catch (err) {
      setError(err?.message || 'Could not load builder fees');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const verify = async (fee) => {
    setBusy(fee.id);
    try {
      const res = await db.functions.invoke('builderFee', { action: 'verify', feeId: fee.id });
      const updated = res.data?.fee;
      if (updated) setFees((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      setError(null);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Could not check that invoice');
    } finally {
      setBusy(null);
    }
  };

  const collected = fees.filter((fee) => fee.status === 'paid').reduce((sum, fee) => sum + Number(fee.fee_usd || 0), 0);
  const outstanding = fees
    .filter((fee) => fee.status === 'awaiting_payment')
    .reduce((sum, fee) => sum + Number(fee.fee_usd || 0), 0);

  return (
    <section className="rounded-lg border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-medium">Builder fees</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            A flat fee per verified build plus a share of realized profit, both collected over Strike.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Collected</p>
            <p className="font-mono text-sm text-emerald-400">{money(collected)}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Outstanding</p>
            <p className="font-mono text-sm text-amber-400">{money(outstanding)}</p>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? 'mr-2 h-3.5 w-3.5 animate-spin' : 'mr-2 h-3.5 w-3.5'} />
            Refresh
          </Button>
        </div>
      </div>

      {!configured && (
        <p className="border-b border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
          {setupDetail ||
            'Strike is not connected yet. Add a valid STRIKE_API_KEY and fee invoices are issued automatically; until then a settled build records the fee as failed with the reason.'}
        </p>
      )}

      {error && (
        <div className="flex items-start gap-3 border-b border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {loading && fees.length === 0 ? (
        <div className="flex items-center gap-2 p-4 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading fees
        </div>
      ) : fees.length === 0 ? (
        <p className="p-4 text-xs text-muted-foreground">
          No fee yet. One is raised when a build settles with realized profit.
        </p>
      ) : (
        <div className="divide-y divide-border">
          {fees.map((fee) => (
            <div key={fee.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm">
                  <span className="font-mono">{money(fee.fee_usd)}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {fee.fee_kind === 'build_usage'
                      ? 'verified build fee'
                      : fee.fee_kind === 'profit_settlement'
                        ? 'profit settled to Strike'
                        : `${fee.fee_bps} bps of ${money(fee.basis_usd)} realized`}
                    {fee.asset ? ` · ${fee.asset}` : ''}
                    {fee.chain ? ` on ${fee.chain}` : ''}
                  </span>
                </p>
                {fee.detail && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{fee.detail}</p>}
              </div>

              <div className="flex items-center gap-2">
                <Badge variant="outline" className={STATUS_STYLES[fee.status] || 'border-border text-muted-foreground'}>
                  {fee.status.replace('_', ' ')}
                </Badge>
                {fee.pay_url && fee.status === 'awaiting_payment' && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={fee.pay_url} target="_blank" rel="noreferrer">
                      <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                      Pay
                    </a>
                  </Button>
                )}
                {fee.strike_invoice_id && fee.status !== 'paid' && (
                  <Button variant="ghost" size="sm" onClick={() => verify(fee)} disabled={busy === fee.id}>
                    {busy === fee.id ? 'Checking' : 'Check'}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}