import { Link, useLocation } from 'react-router-dom';
import { Activity, FileCode2, LayoutDashboard, Network, Receipt, ScrollText, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

const LINKS = [
  { to: '/', label: 'Scanner', icon: Activity },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/transaction-history', label: 'Transactions', icon: Receipt },
  { to: '/strategy-logs', label: 'Strategy logs', icon: ScrollText },
  { to: '/builder', label: 'Builder', icon: Zap },
  { to: '/contracts', label: 'Contracts', icon: FileCode2 },
  { to: '/pipeline', label: 'Pipeline', icon: Network },
];

export default function AppNav() {
  const { pathname } = useLocation();

  return (
    <nav className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1">
      {LINKS.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs transition-colors',
            pathname === to
              ? 'bg-secondary text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <Icon className="h-3.5 w-3.5" />
          {label}
        </Link>
      ))}
    </nav>
  );
}