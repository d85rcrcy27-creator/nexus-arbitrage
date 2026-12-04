const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, RefreshCw } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { chainById } from '@/components/deploy/chains';

export default function DeploymentList({ version, onRefresh }) {
  const [rows, setRows] = useState([]);
  const [checking, setChecking] = useState('');

  useEffect(() => {
    let active = true;
    db.entities.ContractDeployment.list({ sort: '-created_date', limit: 20 })
      .then((page) => {
        if (active) setRows(page.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [version]);

  const recheck = async (row) => {
    setChecking(row.id);
    try {
      await db.functions.invoke('verifyDeployment', {
        chain: row.chain,
        address: row.address,
        txHash: row.tx_hash,
        deployerWallet: row.deployer_wallet,
        feeRecipient: row.fee_recipient,
        feeBps: row.fee_bps,
        poolAddress: row.pool_address,
        notes: row.notes,
      });
      onRefresh?.();
    } finally {
      setChecking('');
    }
  };

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-3 p-4">
        <h2 className="text-sm font-semibold">Recorded deployments</h2>

        {rows.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No deployment recorded yet. Deploy the executor from your wallet, then verify its address above.
          </p>
        )}

        <div className="space-y-2">
          {rows.map((row) => {
            const chain = chainById(row.chain);
            return (
              <div key={row.id} className="rounded-md border border-border/70 p-2.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono">{row.address}</span>
                  <Badge variant={row.status === 'verified' ? 'default' : 'outline'}>{row.status}</Badge>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                  <span>{chain.label}</span>
                  <span>{Number(row.code_size || 0).toLocaleString()} bytes</span>
                  <span>{Number(row.fee_bps || 0)} bps fee</span>
                  <a
                    href={`${chain.explorer}/address/${row.address}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline underline-offset-4"
                  >
                    explorer <ExternalLink className="h-3 w-3" />
                  </a>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => recheck(row)}
                  >
                    {checking === row.id ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1 h-3 w-3" />
                    )}
                    Check again
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}