const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

const money = (value) =>
  value == null ? '—' : '$' + Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });

const RECORDED = 'planned_verified';

export default function RoundTripPlan({ chain, wallet, fromToken, toToken, amount }) {
  const [minProfit, setMinProfit] = useState('5');
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const ready = Boolean(
    chain && chain !== 'solana' && wallet && fromToken && toToken && Number(amount) > 0
  );

  const verify = async () => {
    if (!ready) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await db.functions.invoke('buildAtomicPlan', {
        mode: 'dex_round_trip',
        chain,
        wallet: wallet.trim(),
        fromToken: fromToken.address,
        toToken: toToken.address,
        amount: String(amount),
        slippage: 0.005,
        minProfitUsd: Number(minProfit) || 0,
        feeBps: 500,
        confirmFirstLiveTrade: confirmed,
      });
      setResult(res.data);
    } catch (err) {
      setError(
        err?.response?.data?.error || err?.response?.data?.detail || err.message || 'Round-trip check failed'
      );
    } finally {
      setLoading(false);
    }
  };

  const recorded = result?.status === RECORDED;
  const legs = result?.legs || [];

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Verified round trip</h3>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            Quotes {fromToken?.symbol || 'the input'} to {toToken?.symbol || 'the output'} and back,
            checks balance, allowance, gas and simulation on the first leg, then records a plan only
            if the return clears gas and your floor. Nothing is signed or sent.
          </p>
        </div>
        <Badge variant="outline">EVM</Badge>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Minimum net profit (USD)</Label>
          <Input
            value={minProfit}
            onChange={(event) => setMinProfit(event.target.value)}
            inputMode="decimal"
            className="w-32 font-mono text-sm"
          />
        </div>
        <label className="flex items-center gap-2 pb-2 text-[11px] text-muted-foreground">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="h-3.5 w-3.5 accent-emerald-500"
          />
          Confirm first live trade
        </label>
        <Button onClick={verify} disabled={!ready || loading} size="sm">
          {loading ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
          {loading ? 'Verifying both legs' : 'Verify round trip'}
        </Button>
      </div>

      {!ready && (
        <p className="text-[11px] text-muted-foreground">
          Pick a chain, a wallet and both tokens above. Round-trip verification runs on EVM chains.
        </p>
      )}

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-2 rounded-md border border-border bg-card p-3">
          <div className="flex items-center gap-2">
            {recorded ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            )}
            <span className="text-sm font-medium">{String(result.status || '').replaceAll('_', ' ')}</span>
          </div>

          {legs.length > 0 && (
            <div className="grid gap-2 text-[11px] sm:grid-cols-2">
              {legs.map((leg) => (
                <div key={leg.side} className="rounded border border-border/60 p-2">
                  <p className="text-muted-foreground">
                    {leg.side} · {leg.tool}
                  </p>
                  <p className="font-mono">
                    {leg.from} → {leg.to}
                  </p>
                  <p className="text-muted-foreground">
                    min out {leg.outAmountMin} · {leg.simulated ? 'simulated' : 'quoted only'}
                  </p>
                </div>
              ))}
            </div>
          )}

          {result.netProfitUsd != null && (
            <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
              <div>
                <p className="text-muted-foreground">Notional</p>
                <p className="font-mono">{money(result.notionalUsd)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Gross return</p>
                <p className="font-mono">{money(result.grossReturnUsd)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Gas</p>
                <p className="font-mono">{money(result.gasUsd)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Quoted net</p>
                <p className="font-mono text-foreground">{money(result.netProfitUsd)}</p>
              </div>
            </div>
          )}

          {result.note && <p className="text-[11px] leading-relaxed text-muted-foreground">{result.note}</p>}

          {recorded && (
            <p className="text-[11px] text-muted-foreground">
              Plan recorded for wallet signing. Profit stays quoted, not realized, until a
              receipt-verified confirmation is recorded in transaction history.
            </p>
          )}

          {result.buildFee && (
            <p className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span>
                Build fee {money(result.buildFee.feeUsd)} · {String(result.buildFee.status).replaceAll('_', ' ')}
              </span>
              {result.buildFee.payUrl && (
                <a href={result.buildFee.payUrl} target="_blank" rel="noreferrer" className="text-primary underline">
                  Pay invoice
                </a>
              )}
              {result.buildFee.error && <span className="text-amber-300">{result.buildFee.error}</span>}
            </p>
          )}

          {(result.warnings || []).map((warning) => (
            <p key={warning} className="text-[11px] leading-relaxed text-amber-300">
              {warning}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}