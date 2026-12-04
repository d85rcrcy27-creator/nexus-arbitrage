const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const STATUSES = ['planned', 'submitted', 'confirmed', 'reverted', 'failed'];

export default function OutcomeDialog({ transaction, onClose, onSaved }) {
  const [status, setStatus] = useState('submitted');
  const [realized, setRealized] = useState('');
  const [txHash, setTxHash] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!transaction) return;
    setStatus(transaction.status || 'submitted');
    setRealized(
      transaction.realized_profit_usd == null ? '' : String(transaction.realized_profit_usd)
    );
    setTxHash(transaction.tx_hash || '');
    setError(null);
  }, [transaction]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await db.functions.invoke('recordTransactionOutcome', {
        transactionId: transaction.id,
        status,
        realizedProfitUsd: realized === '' ? null : Number(realized),
        txHash,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Could not save the outcome');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(transaction)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="dark border-border bg-card text-foreground sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">
            Record outcome{transaction ? ` · ${transaction.asset}` : ''}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Marks what actually happened on chain. The entry is written to the strategy log.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Realized profit (USD)</Label>
            <Input
              value={realized}
              onChange={(event) => setRealized(event.target.value)}
              inputMode="decimal"
              placeholder="Leave blank if unknown"
              className="font-mono text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Transaction hash</Label>
            <Input
              value={txHash}
              onChange={(event) => setTxHash(event.target.value)}
              placeholder="0x…"
              className="font-mono text-sm"
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" onClick={save} disabled={saving}>
            {saving ? 'Saving' : 'Save outcome'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}