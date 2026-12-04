const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import ScanHeader from '@/components/carry/ScanHeader';
import ScanStats from '@/components/carry/ScanStats';
import VenueStatus from '@/components/carry/VenueStatus';
import OpportunityTable from '@/components/carry/OpportunityTable';
import OpportunityDetail from '@/components/carry/OpportunityDetail';
import RiskNote from '@/components/carry/RiskNote';

const SORTERS = {
  spread: (a, b) => b.spreadApr - a.spreadApr,
  breakeven: (a, b) => (a.breakEvenHours ?? Infinity) - (b.breakEvenHours ?? Infinity),
  volume: (a, b) => (b.minVolume ?? -1) - (a.minVolume ?? -1),
  asset: (a, b) => a.base.localeCompare(b.base),
};

export default function Opportunities() {
  const [scan, setScan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [auto, setAuto] = useState(true);
  const [query, setQuery] = useState('');
  const [minVolume, setMinVolume] = useState('10000000');
  const [sort, setSort] = useState('spread');
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await db.functions.invoke('scanFundingArb', {});
      setScan(res.data);
      setError(null);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || 'Scan failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!auto) return undefined;
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [auto, load]);

  const labels = useMemo(() => {
    const map = {};
    for (const venue of scan?.venues || []) map[venue.id] = venue.label;
    return map;
  }, [scan]);

  const rows = useMemo(() => {
    const all = scan?.opportunities || [];
    const min = minVolume === 'any' ? 0 : Number(minVolume);
    const term = query.trim().toUpperCase();
    const filtered = all.filter((row) => {
      if (term && !row.base.includes(term)) return false;
      if (min > 0 && (row.minVolume == null || row.minVolume < min)) return false;
      return true;
    });
    return [...filtered].sort(SORTERS[sort] || SORTERS.spread);
  }, [scan, query, minVolume, sort]);

  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <ScanHeader
          generatedAt={scan?.generatedAt}
          loading={loading}
          auto={auto}
          onToggleAuto={setAuto}
          onRefresh={load}
          cached={scan?.cached}
        />

        {error && (
          <div className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">
              <p className="font-medium">Scan failed</p>
              <p className="mt-0.5 text-xs opacity-80">{error}</p>
            </div>
            <Button variant="outline" size="sm" onClick={load}>
              Retry
            </Button>
          </div>
        )}

        {!scan && loading && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="h-24 animate-pulse rounded-lg border border-border bg-card" />
            ))}
          </div>
        )}

        {scan && (
          <>
            <ScanStats scan={scan} />
            <VenueStatus venues={scan.venues} />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter by asset"
                  className="pl-9 font-mono text-sm"
                />
              </div>
              <Select value={minVolume} onValueChange={setMinVolume}>
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any liquidity</SelectItem>
                  <SelectItem value="1000000">Min $1M</SelectItem>
                  <SelectItem value="10000000">Min $10M</SelectItem>
                  <SelectItem value="50000000">Min $50M</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sort} onValueChange={setSort}>
                <SelectTrigger className="w-full sm:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="spread">Sort: spread APR</SelectItem>
                  <SelectItem value="breakeven">Sort: break-even</SelectItem>
                  <SelectItem value="volume">Sort: liquidity</SelectItem>
                  <SelectItem value="asset">Sort: asset</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {rows.length} of {scan.totalPairs} priced pairs · top {scan.opportunities.length}{' '}
                shown
              </span>
              <span>Fees: {scan.feesBasis}</span>
            </div>

            <OpportunityTable rows={rows} labels={labels} onSelect={setSelected} />
            <RiskNote venues={scan.venues} />
          </>
        )}
      </div>

      <OpportunityDetail row={selected} labels={labels} onClose={() => setSelected(null)} />
    </div>
  );
}