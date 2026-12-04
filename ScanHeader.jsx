import { Activity, LayoutDashboard, RefreshCw, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { fmtTime } from './format';

export default function ScanHeader({ generatedAt, loading, auto, onToggleAuto, onRefresh, cached }) {
  return (
    <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-400" />
          <span className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            Perpetual funding
          </span>
        </div>
        <h1 className="mt-1 font-heading text-2xl font-semibold tracking-tight text-foreground">
          Cross-venue funding scanner
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Live rates from public exchange APIs. Snapshot {fmtTime(generatedAt)}
          {cached ? ' (cached 30s)' : ''}.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Switch id="auto-refresh" checked={auto} onCheckedChange={onToggleAuto} />
          <Label htmlFor="auto-refresh" className="text-xs text-muted-foreground">
            Auto 60s
          </Label>
        </div>
        <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading}>
          <RefreshCw className={cn('mr-2 h-3.5 w-3.5', loading && 'animate-spin')} />
          Refresh
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/dashboard">
            <LayoutDashboard className="mr-2 h-3.5 w-3.5" />
            Dashboard
          </Link>
        </Button>
        <Button asChild variant="secondary" size="sm">
          <Link to="/builder">
            <Zap className="mr-2 h-3.5 w-3.5" />
            Atomic builder
          </Link>
        </Button>
      </div>
    </div>
  );
}