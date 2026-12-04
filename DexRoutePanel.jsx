const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Loader2, Route, Copy, RefreshCw } from 'lucide-react';

import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import RoundTripPlan from '@/components/builder/RoundTripPlan';

const CHAINS = [
  { id: 'arbitrum', label: 'Arbitrum One', native: 'ETH' },
  { id: 'base', label: 'Base', native: 'ETH' },
  { id: 'ethereum', label: 'Ethereum', native: 'ETH' },
  { id: 'bnb', label: 'BNB Chain', native: 'BNB' },
  { id: 'polygon', label: 'Polygon PoS', native: 'POL' },
  { id: 'solana', label: 'Solana', native: 'SOL' },
];

function formatAmount(raw, decimals = 18) {
  if (raw == null) return '—';
  const n = Number(raw) / (10 ** Number(decimals));
  return Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: 6 }) : String(raw);
}
function formatUsd(value) {
  return value == null ? '—' : 'USD ' + Number(value).toLocaleString(undefined, { maximumFractionDigits: 4 });
}
function toRawAmount(value, decimals) {
  const s = String(value || '').trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error('Enter a positive decimal amount');
  const parts = s.split('.');
  const fraction = parts[1] || '';
  if (fraction.length > decimals) throw new Error('Amount has too many decimal places');
  const padded = (fraction + '0'.repeat(decimals)).slice(0, decimals) || '0';
  const raw = BigInt(parts[0]) * (10n ** BigInt(decimals)) + BigInt(padded);
  if (raw <= 0n) throw new Error('Amount must be positive');
  return raw.toString();
}

export default function DexRoutePanel({ wallet: walletProp }) {
  const [chain, setChain] = useState('arbitrum');
  const [tokens, setTokens] = useState([]);
  const [fromAddress, setFromAddress] = useState('');
  const [toAddress, setToAddress] = useState('');
  const [amount, setAmount] = useState('10');
  const [wallet, setWallet] = useState(walletProp || '');
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [error, setError] = useState('');
  const [route, setRoute] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { if (walletProp) setWallet(walletProp); }, [walletProp]);

  useEffect(() => {
    let active = true;
    setLoadingTokens(true);
    setError('');
    setRoute(null);
    setTokens([]);
    setFromAddress('');
    setToAddress('');
    db.functions.invoke('getDexRoute', { action: 'tokens', chain })
      .then((res) => {
        if (!active) return;
        const list = res.data?.tokens || [];
        setTokens(list);
        const stable = list.find((t) => ['USDC', 'USDT', 'DAI'].includes(String(t.symbol).toUpperCase()));
        const target = list.find((t) => ['WETH', 'ETH', 'WBTC', 'SOL'].includes(String(t.symbol).toUpperCase()) && t.address !== stable?.address);
        if (stable) setFromAddress(stable.address);
        if (target) setToAddress(target.address);
        else if (list.length > 1) setToAddress(list.find((t) => t.address !== stable?.address)?.address || '');
      })
      .catch((e) => {
        if (active) setError(e?.response?.data?.detail || e?.response?.data?.error || e.message || 'Token catalog unavailable');
      })
      .finally(() => { if (active) setLoadingTokens(false); });
    return () => { active = false; };
  }, [chain]);

  const fromToken = useMemo(() => tokens.find((t) => t.address === fromAddress), [tokens, fromAddress]);
  const toToken = useMemo(() => tokens.find((t) => t.address === toAddress), [tokens, toAddress]);
  const canQuote = Boolean(fromToken && toToken && fromAddress !== toAddress && wallet.trim() && Number(amount) > 0);

  const getQuote = async () => {
    if (!canQuote) return;
    setLoadingQuote(true);
    setError('');
    setRoute(null);
    try {
      const requestAmount = chain === 'solana' ? toRawAmount(amount, Number(fromToken.decimals)) : amount;
      const res = await db.functions.invoke('getDexRoute', {
        action: 'quote', chain, wallet: wallet.trim(),
        fromToken: fromAddress, toToken: toAddress, amount: requestAmount, slippage: 0.005,
      });
      setRoute(res.data);
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e.message || 'Route request failed');
    } finally {
      setLoadingQuote(false);
    }
  };

  const copyRoute = async () => {
    const payload = route?.transactionRequest || (route?.quote?.transaction
      ? { requestId: route.quote.requestId, unsignedTransaction: route.quote.transaction }
      : null);
    if (!payload) return;
    await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const good = route?.status === 'ready_to_sign';
  const needsApproval = route?.status === 'approval_required';
  const estimate = route?.estimate || (route?.quote ? {
    fromAmount: route.quote.inAmount,
    toAmount: route.quote.outAmount,
    toAmountMin: route.quote.otherAmountThreshold,
  } : null);
  const native = CHAINS.find((c) => c.id === chain)?.native || 'native coin';
  const hasTransaction = Boolean(route?.transactionRequest || route?.quote?.transaction);

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Route className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">Live DEX route and RPC check</h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Gets a same-chain quote from LI.FI or Jupiter, then checks RPC health, token balance,
              allowance, gas and simulation. It does not sign or send.
            </p>
          </div>
          <Badge variant="outline">Spot route</Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Chain</Label>
            <Select value={chain} onValueChange={setChain}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CHAINS.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Wallet address</Label>
            <Input value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder={chain === 'solana' ? 'Base58 Solana wallet' : '0x…'} className="font-mono text-xs" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Sell token</Label>
            <Select value={fromAddress} onValueChange={setFromAddress} disabled={loadingTokens || !tokens.length}>
              <SelectTrigger><SelectValue placeholder={loadingTokens ? 'Loading tokens…' : 'Select input token'} /></SelectTrigger>
              <SelectContent>
                {tokens.map((t) => <SelectItem key={t.address} value={t.address}>{t.symbol} · {String(t.address).slice(0, 7)}…{String(t.address).slice(-5)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Buy token</Label>
            <Select value={toAddress} onValueChange={setToAddress} disabled={loadingTokens || !tokens.length}>
              <SelectTrigger><SelectValue placeholder={loadingTokens ? 'Loading tokens…' : 'Select output token'} /></SelectTrigger>
              <SelectContent>
                {tokens.filter((t) => t.address !== fromAddress).map((t) => <SelectItem key={t.address} value={t.address}>{t.symbol} · {String(t.address).slice(0, 7)}…{String(t.address).slice(-5)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs text-muted-foreground">Input amount ({fromToken?.symbol || 'token units'})</Label>
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="font-mono text-sm" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={getQuote} disabled={!canQuote || loadingQuote || loadingTokens}>
            {loadingQuote ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            {loadingQuote ? 'Checking live route' : 'Get live route'}
          </Button>
          <p className="text-[10px] text-muted-foreground">
            {tokens.length ? String(tokens.length) + ' catalog tokens loaded' : loadingTokens ? 'Loading live token catalog' : 'Token catalog not loaded'}
          </p>
        </div>

        {error && <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">{error}</div>}

        {route && (
          <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {good ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <AlertTriangle className="h-4 w-4 text-amber-500" />}
                <span className="text-sm font-medium">{String(route.status || 'route response').replaceAll('_', ' ')}</span>
              </div>
              <Badge variant="outline">{route.provider || 'LI.FI'}</Badge>
            </div>
            {estimate && (
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div><p className="text-muted-foreground">Route tool</p><p className="font-mono">{route.tool || route.router || '—'}</p></div>
                <div><p className="text-muted-foreground">Expected output</p><p className="font-mono">{formatAmount(estimate.toAmount, toToken?.decimals)} {toToken?.symbol}</p></div>
                <div><p className="text-muted-foreground">Minimum output</p><p className="font-mono">{formatAmount(estimate.toAmountMin, toToken?.decimals)} {toToken?.symbol}</p></div>
                <div><p className="text-muted-foreground">Output value</p><p className="font-mono">{formatUsd(estimate.toAmountUSD)}</p></div>
              </div>
            )}
            {route.gas && <p className="text-[11px] text-muted-foreground">RPC gas estimate: {route.gas.estimate || '—'} units · {route.gas.costWei || '—'} wei in {native}</p>}
            {route.simulation?.unitsConsumed != null && <p className="text-[11px] text-muted-foreground">Solana simulation: {Number(route.simulation.unitsConsumed).toLocaleString()} compute units</p>}
            {needsApproval && <p className="text-xs text-amber-300">Token approval is required for spender {route.approvalAddress}. The route is not sign-ready. Approve only the exact amount, then request a fresh quote.</p>}
            {route.error && <p className="text-xs text-destructive">Simulation: {String(route.error)}</p>}
            {good && <p className="text-xs text-emerald-400">{chain === 'solana' ? 'Solana RPC simulation passed.' : 'EVM RPC simulation, input balance and allowance checks passed.'} This is still an unsigned spot swap, not an arbitrage or flash-loan execution.</p>}
            {hasTransaction && (
              <Button size="sm" variant="outline" onClick={copyRoute}>
                <Copy className="mr-2 h-3.5 w-3.5" />{copied ? 'Copied transaction data' : 'Copy unsigned transaction data'}
              </Button>
            )}
          </div>
        )}
        <RoundTripPlan
          chain={chain}
          wallet={wallet}
          fromToken={fromToken}
          toToken={toToken}
          amount={amount}
        />

        <p className="text-[10px] leading-relaxed text-muted-foreground">
          A same-chain spot route is not a guaranteed profit opportunity. Cross-exchange trades require authenticated exchange order adapters and prefunded balances; this panel does not place orders or move funds.
        </p>
      </CardContent>
    </Card>
  );
}