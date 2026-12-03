const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

import { ledgerConn } from './nexusLedger.ts';

// Strike integration, limited to collecting the builder fee on a settled transaction.
// The Strike key lives in the Supabase project's function secrets, so every Strike call goes
// through the deployed nexus-strike-fee bridge, which is reached with the project's service key.
export const DEFAULT_FEE_BPS = 500;
// Flat charge for using the builder, raised on every recorded verified plan.
export const BUILD_USAGE_FEE_USD = 1;

let cache: { key: string; ref: string; at: number } | null = null;
const TTL_MS = 10 * 60 * 1000;

async function bridgeCreds(base44: any) {
  if (cache && Date.now() - cache.at < TTL_MS) return cache;

  const conn = await ledgerConn(base44);
  const res = await fetch(`https://api.supabase.com/v1/projects/${conn.ref}/api-keys`, {
    headers: { Authorization: `Bearer ${conn.token}` },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`Could not read the project keys (${res.status}).`);

  const rows = await res.json();
  const list = Array.isArray(rows) ? rows : [];
  const picked = list.find((k: any) => k.name === 'service_role') || list.find((k: any) => k.type === 'secret');
  if (!picked?.api_key) throw new Error('No project key available for the Strike bridge.');

  cache = { key: picked.api_key, ref: conn.ref, at: Date.now() };
  return cache;
}

async function bridgeCall(base44: any, payload: Record<string, unknown>) {
  let creds;
  try {
    creds = await bridgeCreds(base44);
  } catch (error) {
    return { ok: false, status: 0, code: 'unavailable', data: { message: (error as Error).message } };
  }

  let res;
  try {
    res = await fetch(`https://${creds.ref}.supabase.co/functions/v1/nexus-strike-fee`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: creds.key,
        Authorization: `Bearer ${creds.key}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return { ok: false, status: 0, code: 'unavailable', data: { message: 'The Strike bridge did not answer.' } };
  }

  const text = await res.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { raw: text.slice(0, 240) };
  }

  const ok = res.ok && parsed?.ok !== false;
  return { ok, status: res.status, code: ok ? 'ok' : 'error', data: parsed?.data ?? parsed };
}

export async function strikeConfigured(base44: any) {
  const res = await bridgeCall(base44, { op: 'health' });
  if (!res.ok) {
    return { configured: false, detail: (res.data as any)?.message || 'The Strike bridge is unreachable.' };
  }
  return { configured: Boolean((res.data as any)?.configured), detail: (res.data as any)?.detail || null };
}

// The fee is a share of realized profit, never of a quoted one.
export function feeFor(record: any) {
  const realized = Number(record?.realized_profit_usd ?? 0);
  if (!(realized > 0)) return null;
  const stored = Number(record?.fee_bps);
  const feeBps = Number.isFinite(stored) && stored > 0 ? stored : DEFAULT_FEE_BPS;
  const basisUsd = Math.round(realized * 100) / 100;
  const feeUsd = Math.round(((basisUsd * feeBps) / 10000) * 100) / 100;
  if (!(feeUsd >= 0.1)) return null;
  return { feeBps, basisUsd, feeUsd };
}

// Every fee is issued the same way: a Strike invoice the payer settles themselves.
async function createFee(base44: any, base: any, description: string) {
  const invoice = await bridgeCall(base44, {
    op: 'create',
    // Strike caps correlationId at 40 characters.
    correlationId: `nexus-${base.fee_kind === 'build_usage' ? 'use' : 'profit'}-${base.transaction_id}`.slice(0, 40),
    description: description.slice(0, 200),
    amountUsd: base.fee_usd,
  });

  if (!invoice.ok) {
    const detail =
      invoice.code === 'unavailable'
        ? `The Strike bridge could not be reached: ${String(invoice.data?.message || 'unknown error').slice(0, 180)}`
        : `Strike rejected the invoice: ${String(
            invoice.data?.message || invoice.data?.error || invoice.data?.raw || `HTTP ${invoice.status}`
          ).slice(0, 180)}`;
    const failed = await db.asServiceRole.entities.BuilderFee.create({ ...base, status: 'failed', detail });
    return { fee: failed, error: detail };
  }

  const invoiceId = invoice.data?.invoiceId || null;
  const quote = invoiceId ? await bridgeCall(base44, { op: 'quote', invoiceId }) : { ok: false, data: null };

  const created = await db.asServiceRole.entities.BuilderFee.create({
    ...base,
    status: 'awaiting_payment',
    strike_invoice_id: invoiceId,
    pay_url: invoiceId ? `https://strike.me/pay/${invoiceId}` : null,
    lightning_invoice: quote.ok ? (quote.data as any)?.lnInvoice || null : null,
    detail: quote.ok
      ? 'Strike invoice issued. Pay by Lightning to settle the fee.'
      : 'Strike invoice issued. A Lightning quote could not be generated yet; check again shortly.',
  });

  return { fee: created };
}

// A share of realized profit, raised only after a receipt-verified confirmation.
export async function ensureBuilderFee(base44: any, record: any, actorEmail: string | null) {
  const fee = feeFor(record);
  if (!fee) return { skipped: 'No receipt-verified realized profit to charge on.' };

  const existing = await db.asServiceRole.entities.BuilderFee.filter(
    { transaction_id: record.id, fee_kind: { $ne: 'build_usage' } },
    { limit: 1 }
  );
  const found = (existing.items || [])[0];
  if (found) return { fee: found, existing: true };

  return createFee(
    base44,
    {
      fee_kind: 'profit_share',
      transaction_id: record.id,
      user_id: record.created_by_id || null,
      asset: record.asset,
      chain: record.chain,
      wallet: record.wallet || null,
      fee_bps: fee.feeBps,
      basis_usd: fee.basisUsd,
      fee_usd: fee.feeUsd,
      actor_email: actorEmail || null,
    },
    `Nexus profit share: ${fee.feeBps} bps of $${fee.basisUsd.toFixed(2)} realized on ${record.asset} (${record.chain})`
  );
}

// A flat usage fee per verified plan, so builder use itself is billed.
export async function ensureBuildUsageFee(base44: any, record: any, actorEmail: string | null) {
  const existing = await db.asServiceRole.entities.BuilderFee.filter(
    { transaction_id: record.id, fee_kind: 'build_usage' },
    { limit: 1 }
  );
  const found = (existing.items || [])[0];
  if (found) return { fee: found, existing: true };

  return createFee(
    base44,
    {
      fee_kind: 'build_usage',
      transaction_id: record.id,
      user_id: record.created_by_id || null,
      asset: record.asset,
      chain: record.chain,
      wallet: record.wallet || null,
      fee_bps: 0,
      basis_usd: BUILD_USAGE_FEE_USD,
      fee_usd: BUILD_USAGE_FEE_USD,
      actor_email: actorEmail || null,
    },
    `Nexus build fee: verified route plan on ${record.asset} (${record.chain})`
  );
}

// Realized trading profit leaves the wallet only when its owner pays a Strike invoice from it,
// so settling profit into Strike is an invoice for the amount being moved, not a debit here.
export async function createSettlementInvoice(
  base44: any,
  { amountUsd, note, userId, actorEmail }: { amountUsd: number; note: string; userId: string | null; actorEmail: string | null }
) {
  return createFee(
    base44,
    {
      fee_kind: 'profit_settlement',
      transaction_id: `settle-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      user_id: userId || null,
      fee_bps: 0,
      basis_usd: amountUsd,
      fee_usd: amountUsd,
      actor_email: actorEmail || null,
    },
    note
  );
}

export async function refreshBuilderFee(base44: any, fee: any) {
  if (!fee?.strike_invoice_id || fee.status === 'paid') return fee;

  const res = await bridgeCall(base44, { op: 'get', invoiceId: fee.strike_invoice_id });
  if (!res.ok) return fee;

  const state = String((res.data as any)?.state || '').toUpperCase();
  const status = state === 'PAID' ? 'paid' : state === 'CANCELLED' ? 'cancelled' : 'awaiting_payment';
  if (status === fee.status) return fee;

  return db.asServiceRole.entities.BuilderFee.update(fee.id, {
    status,
    detail:
      status === 'paid'
        ? 'Settled through Strike.'
        : status === 'cancelled'
          ? 'Invoice cancelled in Strike.'
          : fee.detail,
  });
}