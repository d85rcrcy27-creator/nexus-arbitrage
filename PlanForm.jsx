import { Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { fmtApr } from '@/components/carry/format';

const CHAINS = [
  { id: 'arbitrum', label: 'Arbitrum One' },
  { id: 'base', label: 'Base' },
  { id: 'ethereum', label: 'Ethereum' },
  { id: 'polygon', label: 'Polygon PoS' },
];

function Field({ label, hint, children }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default function PlanForm({ form, setForm, rows, onSubmit, loading }) {
  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));
  const selected = rows.find((row) => row.base === form.base) || null;

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Asset">
          <Select
            value={form.base}
            onValueChange={(value) => setForm((prev) => ({ ...prev, base: value }))}
          >
            <SelectTrigger>
              <SelectValue placeholder="Pick an asset" />
            </SelectTrigger>
            <SelectContent>
              {rows.map((row) => (
                <SelectItem key={row.base} value={row.base}>
                  {row.base} · {fmtApr(row.spreadApr)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Chain">
          <Select
            value={form.chain}
            onValueChange={(value) => setForm((prev) => ({ ...prev, chain: value }))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CHAINS.map((chain) => (
                <SelectItem key={chain.id} value={chain.id}>
                  {chain.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Notional (USD)" hint="Borrowed inside the transaction, never posted">
          <Input
            value={form.notionalUsd}
            onChange={set('notionalUsd')}
            inputMode="decimal"
            className="font-mono text-sm"
          />
        </Field>

        <Field label="Minimum profit (USD)" hint="Below this the contract reverts">
          <Input
            value={form.minProfitUsd}
            onChange={set('minProfitUsd')}
            inputMode="decimal"
            className="font-mono text-sm"
          />
        </Field>

        <Field label="Profit share (bps)" hint="Taken from profit only, on-chain">
          <Input
            value={form.feeBps}
            onChange={set('feeBps')}
            inputMode="numeric"
            className="font-mono text-sm"
          />
        </Field>

        <Field label="Your wallet" hint="Receives the profit; also the tx sender">
          <Input
            value={form.wallet}
            onChange={set('wallet')}
            placeholder="0x…"
            className="font-mono text-sm"
          />
        </Field>
      </div>

      {selected && (
        <p className="mt-3 font-mono text-[11px] text-muted-foreground">
          {selected.base} legs · short {selected.short.venue} {fmtApr(selected.short.apr)} · long{' '}
          {selected.long.venue} {fmtApr(selected.long.apr)}
        </p>
      )}

      <Button className="mt-4 w-full sm:w-auto" onClick={onSubmit} disabled={loading || !selected}>
        <Zap className="mr-2 h-3.5 w-3.5" />
        {loading ? 'Building plan' : 'Build plan'}
      </Button>
    </div>
  );
}