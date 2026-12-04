import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Copy, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const money = (value) =>
  value == null ? '—' : '$' + Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });

const TONE = {
  profitable: 'text-emerald-400',
  below_floor: 'text-amber-300',
  not_profitable: 'text-amber-300',
  approval_required: 'text-amber-300',
  insufficient_balance: 'text-amber-300',
  insufficient_native_gas: 'text-amber-300',
};

export default function HuntResults({ result }) {
  const [copied, setCopied] = useState('');

  const copyApproval = async (row) => {
    await navigator.clipboard.writeText(
      JSON.stringify({ to: row.approval.to, data: row.approval.data, value: '0x0' }, null, 2)
    );
    setCopied(row.pair);
    setTimeout(() => setCopied(''), 1500);
  };

  if (!result) return null;

  const rows = result.rows || [];
  const funding = result.funding || [];

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {result.status === 'hunt_complete' && result.profitable > 0 ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          )}
          <span className="text-sm font-medium">
            {String(result.status || '').replaceAll('_', ' ')} · {result.chain}
          </span>
        </div>
        <Badge variant="outline">{result.pairsChecked ?? 0} pairs checked</Badge>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
        <div>
          <p className="text-muted-foreground">Native gas balance</p>
          <p className="font-mono">
            {result.nativeBalance ?? '—'} {result.native || ''}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">Stablecoin held</p>
          <p className="font-mono">
            {funding.length
              ? funding.map((f) => `${f.balance ?? 0} ${f.symbol}`).join(' · ')
              : '—'}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">Sized</p>
          <p className="font-mono">
            {result.sizedUsd ? `${money(result.sizedUsd)} ${result.stable || ''}` : '—'}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">Recorded plans</p>
          <p className="font-mono">{result.recorded ?? 0}</p>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="space-y-1.5">
          {rows.map((row) => (
            <div key={row.pair} className="rounded-md border border-border/70 bg-card p-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{row.pair}</span>
                <span className={`font-mono ${TONE[row.status] || 'text-muted-foreground'}`}>
                  {row.netUsd != null ? `${money(row.netUsd)} net` : String(row.status).replaceAll('_', ' ')}
                </span>
              </div>
              {row.netUsd != null && (
                <p className="mt-0.5 font-mono text-muted-foreground">
                  in {money(row.inUsd)} · out {money(row.outUsd)} · gas {money(row.gasUsd)}
                  {row.recorded ? ' · recorded' : ''}
                </p>
              )}
              {row.reason && <p className="mt-0.5 leading-relaxed text-muted-foreground">{row.reason}</p>}
              {row.approval && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-muted-foreground">
                  <span className="font-mono text-[10px]">
                    approve {row.approval.amount} base units → {String(row.approval.spender).slice(0, 10)}…
                  </span>
                  <button
                    type="button"
                    onClick={() => copyApproval(row)}
                    className="inline-flex items-center gap-1 underline underline-offset-4"
                  >
                    <Copy className="h-3 w-3" />
                    {copied === row.pair ? 'Copied approval call' : 'Copy approval call'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {result.note && <p className="text-[11px] leading-relaxed text-muted-foreground">{result.note}</p>}

      {result.status === 'insufficient_funding' && (
        <p className="flex items-start gap-1.5 text-[11px] text-amber-300">
          <Wallet className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Send a small stablecoin balance to this wallet on {result.chain}; native gas alone cannot
          fund a round trip.
        </p>
      )}

      {(result.recorded ?? 0) > 0 && (
        <Link to="/transaction-history" className="text-[11px] underline underline-offset-4">
          Open the queued plans in transaction history
        </Link>
      )}
    </div>
  );
}