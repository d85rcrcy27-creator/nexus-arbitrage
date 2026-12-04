const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useState } from 'react';
import { Bot, Loader2, Play } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function AutoRunPanel() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const run = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await db.functions.invoke('autoBuildPlans', {});
      setResult(res.data);
    } catch (err) {
      setResult(null);
      setError(err?.response?.data?.error || err?.message || 'Could not run the scan');
    } finally {
      setRunning(false);
    }
  };

  const dex = result?.dexPlan;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Bot className="h-4 w-4" />
            Automated runs
          </CardTitle>
          <CardDescription className="mt-1 text-xs leading-relaxed">
            Scans funding and cross-exchange dislocations and writes the audit trail. Exchange plan
            creation stays paused: a funding rate is not an executable route, and no authenticated
            order adapter or prefunded balance is configured. On-chain routes are verified in the
            round-trip panel below, with your wallet.
          </CardDescription>
        </div>
        <Button size="sm" onClick={run} disabled={running} className="shrink-0">
          {running ? (
            <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="mr-2 h-3.5 w-3.5" />
          )}
          Run scan check
        </Button>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">
        {error && <p className="text-destructive">{error}</p>}
        {!error && !result && (
          <p>Results of the last run appear here, and every run is written to the strategy log.</p>
        )}
        {result && (
          <div className="space-y-1">
            <p>
              <span className="text-foreground">{result.scannedPairs ?? 0} observations scanned</span>
              , no exchange plan created.
            </p>
            {dex ? (
              <p>
                On-chain round trip: <span className="text-foreground">{String(dex.status).replaceAll('_', ' ')}</span>
                {dex.recorded ? ` · plan ${dex.transactionId}` : ''}
                {dex.netProfitUsd != null ? ` · quoted net $${dex.netProfitUsd}` : ''}
              </p>
            ) : (
              <p>Add a wallet and pair in the round-trip panel to verify an on-chain route.</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}