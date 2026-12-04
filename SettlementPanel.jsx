const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useCallback, useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, ArrowDownToLine, ExternalLink, Loader2 } from 'lucide-react';

const money = (value) =>
  value == null
    ? '—'
    : '$' + Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function SettlementPanel() {
  const [realized, setRealized] = useState(null);
  const [settlements, setSettlements] = useState([]);
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [totals, page] = await Promise.all([
        db.entities.AtomicTransaction.aggregate({
          query: { status: 'confirmed' },
          sum: ['realized_profit_usd'],
        }),
        db.entities.BuilderFee.filter(
          { fee_kind: 'profit_settlement' },
          { sort: '-created_date', limit: 10 }
        ),
      ]);
      const row = (totals?.rows || [])[0] || null;
      setRealized(Number(row?.sum_realized_profit_usd || 0));
      setSettlements(page.items || []);
      setError(null);
    } catch (err) {
      setError(err?.message || 'Could not load settlement totals');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const moved = settlements
    .filter((row) => row.status === 'paid' || row.status === 'awaiting_payment')
    .reduce((sum, row) => sum + Number(row.fee_usd || 0), 0);
  const open = realized == null ? null : Math.max(0, Math.round((realized - moved) * 100) / 100);

  useEffect(() => {
    if (open != null && open > 0 && !amount) setAmount(open.toFixed(2));
  }, [open, amount]);

  const create = async () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter a positive amount');
      return;
    }
    setBusy(true);
    try {
      const res = await db.functions.invoke('builderFee', {
        action: 'settle',
        amountUsd: value,
        note: `Profit settlement to Strike: ${money(value)}`,
      });
      if (res.data?.error) setError(res.data.error);
      else setError(null);
      if (res.data?.fee) setSettlements((prev) => [res.data.fee, ...prev]);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Could not create the invoice');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-lg border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ArrowDownToLine className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-medium">Send profit to Strike</h2>
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Realized profit lands in the trading wallet. Paying a Strike invoice from that wallet
            moves it into your Strike balance. This app never signs or debits anything.
          </p>
        </div>
        <Badge variant="outline">{loading ? 'loading' : 'Strike destination'}</Badge>
      </div>

      <div className="grid gap-2 border-b border-border p-4 sm:grid-cols-3">
        <div className="rounded-md border border-border/70 p-3">
          <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Realized profit</p>
          <p className="font-mono text-sm">{money(realized)}</p>
        </div>
        <div className="rounded-md border border-border/70 p-3">
          <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Invoiced to Strike</p>
          <p className="font-mono text-sm">{money(moved)}</p>
        </div>
        <div className="rounded-md border border-border/70 p-3">
          <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Not yet moved</p>
          <p className="font-mono text-sm text-emerald-400">{money(open)}</p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 border-b border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Amount to move (USD)</Label>
          <Input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            className="w-36 font-mono text-sm"
          />
        </div>
        <Button onClick={create} disabled={busy || !amount} size="sm">
          {busy ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
          {busy ? 'Creating invoice' : 'Create Strike invoice'}
        </Button>
      </div>

      {settlements.length > 0 && (
        <div className="divide-y divide-border border-t border-border">
          {settlements.map((row) => (
            <div key={row.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm">
                  <span className="font-mono">{money(row.fee_usd)}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {row.status === 'paid' ? 'settled in Strike' : row.status.replace('_', ' ')}
                  </span>
                </p>
                {row.detail && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{row.detail}</p>}
              </div>
              {row.pay_url && row.status === 'awaiting_payment' && (
                <Button variant="outline" size="sm" asChild>
                  <a href={row.pay_url} target="_blank" rel="noreferrer">
                    <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                    Pay from wallet
                  </a>
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}