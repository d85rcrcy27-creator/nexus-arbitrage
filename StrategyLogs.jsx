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
import LogList from '@/components/audit/LogList';

const SEVERITIES = ['info', 'warning', 'error', 'critical'];
const EVENTS = ['auto_run', 'build_planned', 'build_rejected', 'build_error', 'outcome_recorded'];

export default function StrategyLogs() {
  const [rows, setRows] = useState([]);
  const [severity, setSeverity] = useState('all');
  const [event, setEvent] = useState('all');
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(
    async (next) => {
      setLoading(true);
      try {
        const query = {};
        if (severity !== 'all') query.severity = severity;
        if (event !== 'all') query.event_type = event;
        const page = await db.entities.StrategyLog.filter(query, {
          sort: '-created_date',
          limit: 50,
          ...(next ? { cursor: next } : {}),
        });
        const items = page.items || [];
        setRows((prev) => (next ? [...prev, ...items] : items));
        setCursor(page.next_cursor || null);
        setHasMore(Boolean(page.has_more));
        setError(null);
      } catch (err) {
        setError(err?.message || 'Could not load the strategy log');
      } finally {
        setLoading(false);
      }
    },
    [severity, event]
  );

  useEffect(() => {
    load(null);
  }, [load]);

  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Audit</p>
            <h1 className="mt-1 font-heading text-2xl font-semibold tracking-tight">Strategy logs</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Every build request, rejection, error and recorded outcome, in order.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={severity} onValueChange={setSeverity}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All severities</SelectItem>
                {SEVERITIES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={event} onValueChange={setEvent}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All events</SelectItem>
                {EVENTS.map((value) => (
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
            Loading log entries
          </div>
        ) : (
          <LogList rows={rows} />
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
      </div>
    </div>
  );
}