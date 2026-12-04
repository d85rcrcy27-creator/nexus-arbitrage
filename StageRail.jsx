import { AlertTriangle, CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

const TONE = {
  ready: { icon: CheckCircle2, iconClass: 'text-emerald-500', badge: 'bg-emerald-500/10 text-emerald-600' },
  action_required: { icon: AlertTriangle, iconClass: 'text-amber-500', badge: 'bg-amber-500/10 text-amber-600' },
  degraded: { icon: AlertTriangle, iconClass: 'text-amber-500', badge: 'bg-amber-500/10 text-amber-600' },
  blocked: { icon: XCircle, iconClass: 'text-destructive', badge: 'bg-destructive/10 text-destructive' },
  error: { icon: XCircle, iconClass: 'text-destructive', badge: 'bg-destructive/10 text-destructive' },
  waiting: { icon: CircleDashed, iconClass: 'text-muted-foreground', badge: 'bg-muted text-muted-foreground' },
};

export default function StageRail({ stages }) {
  return (
    <ol>
      {stages.map((stage, index) => {
        const tone = TONE[stage.status] || TONE.waiting;
        const Icon = tone.icon;
        return (
          <li key={stage.key} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-card', tone.iconClass)}>
                <Icon className="h-4 w-4" />
              </span>
              {index < stages.length - 1 && <span className="my-1 w-px flex-1 bg-border" />}
            </div>
            <div className="min-w-0 flex-1 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">{stage.label}</p>
                <span className={cn('rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide', tone.badge)}>
                  {String(stage.status).replace(/_/g, ' ')}
                </span>
              </div>
              <p className="mt-0.5 break-words font-mono text-[11px] leading-relaxed text-muted-foreground">
                {stage.detail}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}