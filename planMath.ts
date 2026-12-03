const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

// Shared plan arithmetic used by both the single-route builder and the automated hunt.
// Keeping it here means the duplicate guard, profit maths and warnings can never drift apart.

export const DUPLICATE_WINDOW_MIN = 30;

export const round = (value, digits) =>
  Number.isFinite(value) ? Number(value.toFixed(digits)) : null;

export const toHuman = (raw, decimals) => Number(raw) / 10 ** Number(decimals || 18);

export const feeShare = (netUsd, feeBps) => Math.max(0, netUsd) * (feeBps / 10000);

// The same wallet and pair inside the window is the same trade, whether it was queued by hand
// or by the hunt.
export async function findDuplicatePlan(base44, { chainKey, wallet, pair, windowMin = DUPLICATE_WINDOW_MIN }) {
  const recent = await db.entities.AtomicTransaction.filter(
    { chain: chainKey, wallet, execution_mode: 'dex_round_trip' },
    { sort: '-created_date', limit: 20 }
  );
  const cutoff = Date.now() - windowMin * 60000;
  return (
    (recent.items || []).find(
      (row) =>
        row.asset === pair &&
        new Date(row.created_date).getTime() >= cutoff &&
        ['planned', 'submitted', 'confirmed'].includes(row.status)
    ) || null
  );
}

export const planWarnings = (netUsd, gasUsd) => {
  const warnings = [];
  if (gasUsd > 0 && netUsd < gasUsd * 3) {
    warnings.push(
      'Net profit covers gas less than three times over, so one failed attempt can erase several wins.'
    );
  }
  warnings.push(
    'Both legs are separate live quotes against current pool state, not one composed atomic call: re-quote before each signature and treat the second leg as movable.'
  );
  warnings.push(
    'Profit is quoted, not realized. It becomes realized only from a receipt-verified confirmed transaction.'
  );
  return warnings;
};