const money = (value) =>
  value == null ? '—' : '$' + Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });

const signed = (value) => {
  const n = Number(value) || 0;
  return `${n >= 0 ? '+' : '-'}$${Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
};

export default function ReconciliationCards({ totals, chains }) {
  const cards = [
    { label: 'Quoted', value: money(totals?.quoted_usd) },
    { label: 'Realized', value: money(totals?.realized_usd) },
    { label: 'Fees', value: money(totals?.fees_usd) },
    {
      label: 'Drift',
      value: signed(totals?.drift_usd),
      tone: (Number(totals?.drift_usd) || 0) < 0 ? 'text-amber-600' : 'text-emerald-600',
    },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="rounded-lg border border-border bg-card p-3">
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{card.label}</p>
            <p className={`mt-1 font-mono text-sm ${card.tone || ''}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {chains?.length > 0 && (
        <div className="space-y-1">
          {chains.map((row) => (
            <div key={row.chain} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-1.5 text-xs">
              <span className="capitalize">{row.chain}</span>
              <span className="font-mono text-muted-foreground">
                {row.receipts} receipts · realized {money(row.realized_usd)} · fees {money(row.fees_usd)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}