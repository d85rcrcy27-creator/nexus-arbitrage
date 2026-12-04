const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { chainById } from '@/components/deploy/chains';

export default function DeploymentForm({ chain, feeRecipient, feeBps, onRecorded }) {
  const [address, setAddress] = useState('');
  const [txHash, setTxHash] = useState('');
  const [deployer, setDeployer] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const current = chainById(chain);

  const record = async () => {
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await db.functions.invoke('verifyDeployment', {
        chain,
        address: address.trim(),
        txHash: txHash.trim(),
        deployerWallet: deployer.trim(),
        feeRecipient: feeRecipient.trim(),
        feeBps: Number(feeBps) || 0,
        poolAddress: current.pool,
        notes: notes.trim(),
      });
      setResult(res.data);
      onRecorded?.();
    } catch (err) {
      setError(err?.response?.data?.error || err?.response?.data?.note || err?.message || 'Could not verify');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold">Record a deployment and verify its bytecode</h2>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Paste the deployed address. The app reads the chain directly and confirms code exists there;
          it never deploys or signs.
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Contract address on {current.label}</Label>
            <Input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="0x…"
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Deployment tx hash (optional)</Label>
            <Input
              value={txHash}
              onChange={(event) => setTxHash(event.target.value)}
              placeholder="0x…"
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Deployer wallet (optional)</Label>
            <Input
              value={deployer}
              onChange={(event) => setDeployer(event.target.value)}
              placeholder="0x…"
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Notes (optional)</Label>
            <Input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Audit reference" />
          </div>
        </div>

        <Button size="sm" onClick={record} disabled={loading || !address.trim()}>
          {loading ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
          {loading ? 'Checking the chain' : 'Verify and record'}
        </Button>

        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-1 rounded-md border border-border bg-muted/20 p-3 text-[11px]">
            <p className="flex items-center gap-1.5 text-foreground">
              {result.status === 'verified' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
              {String(result.status || '').replaceAll('_', ' ')} · {Number(result.codeSize || 0).toLocaleString()} bytes of code
            </p>
            <p className="leading-relaxed text-muted-foreground">{result.note}</p>
            {result.explorer && (
              <a href={result.explorer} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                Open on the block explorer
              </a>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}