const money = (value) =>
  value == null ? '—' : '$' + Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });

const short = (hash) => (hash ? `${hash.slice(0, 8)}…${hash.slice(-6)}` : '—');

export default function LedgerTable({ receipts }) {
  if (!receipts?.length) {
    return (
      <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
        No receipts in the ledger yet. Run the supervisor after a transaction is mined and its outcome recorded.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="text-[10px] uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="pb-2 pr-3 font-medium">Chain</th>
            <th className="pb-2 pr-3 font-medium">Asset</th>
            <th className="pb-2 pr-3 font-medium">Status</th>
            <th className="pb-2 pr-3 text-right font-medium">Quoted</th>
            <th className="pb-2 pr-3 text-right font-medium">Realized</th>
            <th className="pb-2 pr-3 text-right font-medium">Fees</th>
            <th className="pb-2 font-medium">Hash</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {receipts.map((row) => (
            <tr key={row.id || row.tx_hash}>
              <td className="py-2 pr-3 capitalize">{row.chain}</td>
              <td className="py-2 pr-3">{row.asset || '—'}</td>
              <td className="py-2 pr-3">
                <span className={row.status === 'confirmed' ? 'text-emerald-600' : 'text-amber-600'}>{row.status}</span>
              </td>
              <td className="py-2 pr-3 text-right font-mono">{money(row.quoted_profit_usd)}</td>
              <td className="py-2 pr-3 text-right font-mono">{money(row.realized_profit_usd)}</td>
              <td className="py-2 pr-3 text-right font-mono">
                {money((Number(row.gas_usd) || 0) + (Number(row.swap_fees_usd) || 0) + (Number(row.loan_fee_usd) || 0))}
              </td>
              <td className="py-2 font-mono text-muted-foreground">{short(row.tx_hash)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}