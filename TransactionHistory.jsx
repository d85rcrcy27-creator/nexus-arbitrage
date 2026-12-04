const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import AppNav from '@/components/nav/AppNav';
import TransactionTable from '@/components/history/TransactionTable';
import OutcomeDialog from '@/components/history/OutcomeDialog';
import FeeLedger from '@/components/history/FeeLedger';
import SettlementPanel from '@/components/history/SettlementPanel';

const STATUSES = ['planned', 'submitted', 'confirmed', 'reverted', 'failed'];

export default function TransactionHistory() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('all');
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = useCallback(
    async (next) => {
      setLoading(true);
      try {
        const options = { sort: '-created_date', limit: 50, ...(next ? { cursor: next } : {}) };
        const page =
          status === 'all'
            ? await db.entities.AtomicTransaction.list(options)
            : await db.entities.AtomicTransaction.filter({ status }, options);
        const items = page.items || [];
        setRows((prev) => (next ? [...prev, ...items] : items));
        setCursor(page.next_cursor || null);
        setHasMore(Boolean(page.has_more));
        setError(null);
      } catch (err) {
        setError(err?.message || 'Could not load transactions');
      } finally {
        setLoading(false);
      }
    },
    [status]
  );

  useEffect(() => {
    load(null);
  }, [load]);

  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Ledger</p>
            <h1 className="mt-1 font-heading text-2xl font-semibold tracking-tight">
              Transaction history
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Every plan built on the builder, with gas, planned profit and what settled.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {STATUSES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => load(null)} disabled={loading}>
              <RefreshCw className={loading ? 'mr-2 h-3.5 w-3.5 animate-spin' : 'mr-2 h-3.5 w-3.5'} />
              Refresh
            </Button>
          </div>
        </div>

        <AppNav />

        {error && (
          <div className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-xs">{error}</p>
          </div>
        )}

        {loading && rows.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading builds
          </div>
        ) : (
          <TransactionTable rows={rows} onEdit={setEditing} />
        )}

        {hasMore && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => load(cursor)}
            disabled={loading}
            className="w-full sm:w-auto"
          >
            {loading ? 'Loading' : 'Load more'}
          </Button>
        )}

        <SettlementPanel />
        <FeeLedger />
      </div>

      <OutcomeDialog
        transaction={editing}
        onClose={() => setEditing(null)}
        onSaved={() => load(null)}
      />
    </div>
  );
}