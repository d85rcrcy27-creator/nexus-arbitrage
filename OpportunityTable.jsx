import { AlertTriangle } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { fmtApr, fmtHours, fmtUsd } from './format';

export default function OpportunityTable({ rows, labels, onSelect }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-10 text-center text-sm text-muted-foreground">
        No positive spreads match these filters in the current snapshot.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Asset</TableHead>
            <TableHead>Short leg · high funding</TableHead>
            <TableHead>Long leg · low funding</TableHead>
            <TableHead className="text-right">Spread APR</TableHead>
            <TableHead className="text-right">Break-even</TableHead>
            <TableHead className="text-right">24h vol · weaker leg</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.base}
              onClick={() => onSelect(row)}
              className="cursor-pointer border-border/60"
            >
              <TableCell>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-sm font-semibold">{row.base}</span>
                  {row.priceDivergence != null && row.priceDivergence > 0.02 && (
                    <AlertTriangle
                      className="h-3.5 w-3.5 text-amber-400"
                      aria-label="Venue prices disagree"
                    />
                  )}
                </div>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {labels[row.short.venue] || row.short.venue}
                  </Badge>
                  <span className="font-mono text-xs text-emerald-400">{fmtApr(row.short.apr)}</span>
                </div>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {labels[row.long.venue] || row.long.venue}
                  </Badge>
                  <span className="font-mono text-xs text-rose-400">{fmtApr(row.long.apr)}</span>
                </div>
              </TableCell>
              <TableCell className="text-right font-mono text-sm">{fmtApr(row.spreadApr)}</TableCell>
              <TableCell className="text-right font-mono text-xs">
                {fmtHours(row.breakEvenHours)}
              </TableCell>
              <TableCell className="text-right font-mono text-xs text-muted-foreground">
                {fmtUsd(row.minVolume)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}