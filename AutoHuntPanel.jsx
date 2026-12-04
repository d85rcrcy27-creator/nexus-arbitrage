const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useState } from 'react';
import { Loader2, Radar } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import HuntResults from '@/components/builder/HuntResults';

const CHAINS = [
  { id: 'arbitrum', label: 'Arbitrum One' },
  { id: 'base', label: 'Base' },
  { id: 'polygon', label: 'Polygon PoS' },
  { id: 'ethereum', label: 'Ethereum' },
  { id: 'bnb', label: 'BNB Chain' },
];

export default function AutoHuntPanel() {
  const [chain, setChain] = useState('arbitrum');
  const [wallet, setWallet] = useState('');
  const [amountUsd, setAmountUsd] = useState('');
  const [minProfit, setMinProfit] = useState('1');
  const [pairs, setPairs] = useState('4');
  const [attested, setAttested] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const run = async () => {
    setRunning(true);
    setError('');
    setResult(null);
    try {
      const res = await db.functions.invoke('autoHuntRoutes', {
        chain,
        wallet: wallet.trim(),
        amountUsd: Number(amountUsd) || 0,
        minProfitUsd: Number(minProfit) || 0,
        maxPairs: Number(pairs) || 4,
        feeBps: 500,
        confirmFirstLiveTrade: attested,
      });
      setResult(res.data);
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.note || err?.message || 'Hunt failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 p-4">
        <div>
          <div className="flex items-center gap-2">
            <Radar className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Automated route hunt</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            One run checks a bounded set of stablecoin round trips against live quotes, your wallet
            balance, allowance, gas and a chain simulation. It reports exactly what the wallet is
            short of and queues only routes that clear gas and your profit floor. Nothing is signed
            or sent.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
            <Label className="text-xs text-muted-foreground">Funding wallet</Label>
            <Input
              value={wallet}
              onChange={(e) => setWallet(e.target.value)}
              placeholder="0x…"
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Size (USD, blank = whole balance)</Label>
            <Input
              value={amountUsd}
              onChange={(e) => setAmountUsd(e.target.value)}
              inputMode="decimal"
              placeholder="50"
              className="font-mono text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Minimum net profit (USD)</Label>
            <Input
              value={minProfit}
              onChange={(e) => setMinProfit(e.target.value)}
              inputMode="decimal"
              className="font-mono text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Pairs to check</Label>
            <Input
              value={pairs}
              onChange={(e) => setPairs(e.target.value)}
              inputMode="numeric"
              className="font-mono text-sm"
            />
          </div>
          <label className="flex items-end gap-2 pb-2 text-[11px] leading-snug text-muted-foreground">
            <input
              type="checkbox"
              checked={attested}
              onChange={(e) => setAttested(e.target.checked)}
              className="mb-0.5 h-3.5 w-3.5 accent-emerald-500"
            />
            I verify each plan in my wallet before signing, and accept that quoted profit is not realized profit.
          </label>
        </div>

        <Button onClick={run} disabled={running || !wallet.trim()} size="sm">
          {running ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Radar className="mr-2 h-3.5 w-3.5" />}
          {running ? 'Hunting live routes' : 'Run automated hunt'}
        </Button>

        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        <HuntResults result={result} />
      </CardContent>
    </Card>
  );
}