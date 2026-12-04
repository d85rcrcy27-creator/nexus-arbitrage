import { useState } from 'react';
import { Copy, FileCode2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DEPLOY_CHAINS, chainById } from '@/components/deploy/chains';

export default function DeployKit({ chain, setChain, feeRecipient, setFeeRecipient, feeBps, setFeeBps }) {
  const [copied, setCopied] = useState('');
  const current = chainById(chain);

  const constructorArgs = `("${current.pool}", "${feeRecipient || '0x…'}", ${Number(feeBps) || 0})`;

  const copy = async (label, value) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(''), 1500);
  };

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-center gap-2">
          <FileCode2 className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold">Deploy the atomic executor</h2>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          One transaction borrows from Aave, swaps on two venues, repays the loan and pays your fee
          share out of profit. It reverts if profit is under the floor, so a bad block costs gas,
          never principal. Deploy it from your own wallet; this app never holds a key.
        </p>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Chain</Label>
            <Select value={chain} onValueChange={setChain}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {DEPLOY_CHAINS.map((item) => (
                  <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Fee recipient</Label>
            <Input
              value={feeRecipient}
              onChange={(event) => setFeeRecipient(event.target.value)}
              placeholder="0x… platform treasury"
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Fee (bps of profit, max 2000)</Label>
            <Input
              value={feeBps}
              onChange={(event) => setFeeBps(event.target.value)}
              inputMode="numeric"
              className="font-mono text-sm"
            />
          </div>
        </div>

        <div className="space-y-2 rounded-md border border-border/70 bg-muted/20 p-3 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-muted-foreground">Aave V3 pool on {current.label}</p>
              <p className="font-mono">{current.pool || 'Not available on this chain'}</p>
            </div>
            {current.pool && (
              <Button size="sm" variant="outline" onClick={() => copy('pool', current.pool)}>
                <Copy className="mr-1.5 h-3.5 w-3.5" />
                {copied === 'pool' ? 'Copied' : 'Copy'}
              </Button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
            <div>
              <p className="text-muted-foreground">Constructor arguments</p>
              <p className="break-all font-mono">{constructorArgs}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => copy('args', constructorArgs)}>
              <Copy className="mr-1.5 h-3.5 w-3.5" />
              {copied === 'args' ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>

        <ol className="list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-muted-foreground">
          <li>Open the executor source, compile with Solidity 0.8.24 or newer, and read it before deploying.</li>
          <li>Deploy with the constructor arguments above from the wallet that will submit trades.</li>
          <li>Record the address below so the app can confirm the bytecode exists on that chain.</li>
          <li>Fund that wallet with native gas only. The loan supplies the traded capital.</li>
        </ol>

        {!current.pool && (
          <p className="text-[11px] text-amber-300">
            BNB Chain has no Aave V3 pool, so the flash-loan path cannot run there. Use Arbitrum, Base,
            Polygon or Ethereum.
          </p>
        )}
      </CardContent>
    </Card>
  );
}