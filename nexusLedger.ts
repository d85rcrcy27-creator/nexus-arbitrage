const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

// Supabase ledger for the Nexus pipeline.
// Reads and writes go through the Management API SQL endpoint, which works even when a
// project's REST host is not serving. Receipts come from verified on-chain data only.
const MGMT = 'https://api.supabase.com/v1';

type Conn = { token: string; ref: string; projectName: string };
export type Project = { ref: string; name: string; accessible: boolean };

let cached: { key: string; at: number; conn: Conn } | null = null;
const TTL_MS = 5 * 60 * 1000;

async function token(base44: any): Promise<string> {
  const { accessToken } = await db.asServiceRole.connectors.getConnection('supabase');
  if (!accessToken) throw new Error('Supabase is not connected to this app.');
  return accessToken as string;
}

async function projectList(accessToken: string): Promise<{ ref: string; name: string }[]> {
  const res = await fetch(`${MGMT}/projects`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`Supabase project list failed (${res.status}).`);
  const rows = await res.json();
  return (Array.isArray(rows) ? rows : []).map((p: any) => ({
    ref: String(p.ref),
    name: String(p.name || p.ref),
  }));
}

async function probe(accessToken: string, ref: string) {
  try {
    const res = await fetch(`${MGMT}/projects/${ref}/database/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'select 1 as ok' }),
      signal: AbortSignal.timeout(12000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function savedRef(base44: any): Promise<string | null> {
  try {
    const page = await db.asServiceRole.entities.LedgerConfig.list({ sort: '-created_date', limit: 1 });
    const row = Array.isArray(page?.items) ? page.items[0] : null;
    return row?.project_ref || null;
  } catch {
    return null;
  }
}

// Every project on the connection, with a live reachability check, so the operator can choose
// which database holds the ledger instead of the app guessing.
export async function listProjects(base44: any): Promise<{ projects: Project[]; selected: string | null }> {
  const accessToken = await token(base44);
  const projects = await projectList(accessToken);
  const selected = await savedRef(base44);
  const out: Project[] = [];
  for (const project of projects) {
    out.push({ ...project, accessible: await probe(accessToken, project.ref) });
  }
  return { projects: out, selected };
}

export async function ledgerConn(base44: any, explicitRef?: string): Promise<Conn> {
  const wanted = explicitRef || (await savedRef(base44)) || '';
  const key = wanted || 'auto';
  if (cached && cached.key === key && Date.now() - cached.at < TTL_MS) return cached.conn;

  const accessToken = await token(base44);
  const projects = await projectList(accessToken);
  if (!projects.length) throw new Error('No Supabase project on this connection.');

  const preferred = wanted ? projects.find((p) => p.ref === wanted) : null;
  if (wanted && !preferred) throw new Error('The selected Supabase project is no longer on this connection.');

  const candidates = preferred
    ? [preferred]
    : [
        projects.find((p) => /nexus|arbivault|arbitrage/i.test(p.name)),
        ...projects,
      ].filter(Boolean) as { ref: string; name: string }[];

  const unique = candidates.filter((p, i) => candidates.findIndex((x) => x.ref === p.ref) === i);

  for (const project of unique) {
    if (await probe(accessToken, project.ref)) {
      const conn = { token: accessToken, ref: project.ref, projectName: project.name };
      cached = { key, at: Date.now(), conn };
      return conn;
    }
  }

  throw new Error(
    `No Supabase database answered. Paused: ${unique.map((p) => p.name).join(', ')}. Resume one in Supabase, then run again.`
  );
}

export async function sql(conn: Conn, query: string) {
  const res = await fetch(`${MGMT}/projects/${conn.ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${conn.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase SQL failed (${res.status}): ${text.slice(0, 240)}`);
  return text ? JSON.parse(text) : null;
}

const lit = (value: unknown) => {
  if (value == null) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return `'${String(value).replace(/'/g, "''")}'`;
};

export const SCHEMA_SQL = `
create table if not exists nexus_receipts (
  id bigserial primary key,
  tx_hash text unique,
  source_transaction_id text,
  chain text not null,
  asset text,
  status text not null,
  wallet text,
  quoted_profit_usd numeric,
  realized_profit_usd numeric,
  gas_usd numeric,
  swap_fees_usd numeric,
  loan_fee_usd numeric,
  verified boolean not null default false,
  recorded_at timestamptz not null default now()
);
create index if not exists nexus_receipts_chain_idx on nexus_receipts (chain);
create table if not exists nexus_reconciliation (
  id bigserial primary key,
  snapshot_at timestamptz not null default now(),
  chain text,
  receipts integer not null default 0,
  quoted_usd numeric not null default 0,
  realized_usd numeric not null default 0,
  fees_usd numeric not null default 0,
  drift_usd numeric not null default 0
);
create table if not exists nexus_supervisor_runs (
  id bigserial primary key,
  ran_at timestamptz not null default now(),
  actor_email text,
  stages jsonb,
  blocked_at text,
  receipts_synced integer not null default 0,
  note text
);
`;

export async function ensureSchema(conn: Conn) {
  await sql(conn, SCHEMA_SQL);
  return true;
}

export type ReceiptRow = {
  tx_hash: string;
  source_transaction_id: string;
  chain: string;
  asset: string | null;
  status: string;
  wallet: string | null;
  quoted_profit_usd: number | null;
  realized_profit_usd: number | null;
  gas_usd: number | null;
  swap_fees_usd: number | null;
  loan_fee_usd: number | null;
  verified: boolean;
};

const isHash = (value: string) => /^0x[a-fA-F0-9]{64}$/.test(value);

export async function upsertReceipts(conn: Conn, rows: ReceiptRow[]) {
  const safe = rows.filter((r) => isHash(r.tx_hash)).slice(0, 100);
  if (!safe.length) return 0;

  const values = safe
    .map(
      (r) =>
        `(${[
          lit(r.tx_hash),
          lit(r.source_transaction_id),
          lit(r.chain),
          lit(r.asset),
          lit(r.status),
          lit(r.wallet),
          lit(r.quoted_profit_usd),
          lit(r.realized_profit_usd),
          lit(r.gas_usd),
          lit(r.swap_fees_usd),
          lit(r.loan_fee_usd),
          lit(r.verified),
        ].join(', ')})`
    )
    .join(', ');

  await sql(
    conn,
    `insert into nexus_receipts
       (tx_hash, source_transaction_id, chain, asset, status, wallet,
        quoted_profit_usd, realized_profit_usd, gas_usd, swap_fees_usd, loan_fee_usd, verified)
     values ${values}
     on conflict (tx_hash) do update set
       status = excluded.status,
       wallet = excluded.wallet,
       quoted_profit_usd = excluded.quoted_profit_usd,
       realized_profit_usd = excluded.realized_profit_usd,
       gas_usd = excluded.gas_usd,
       swap_fees_usd = excluded.swap_fees_usd,
       loan_fee_usd = excluded.loan_fee_usd,
       verified = excluded.verified`
  );

  return safe.length;
}

export async function listReceipts(conn: Conn, limit = 50) {
  const rows = await sql(
    conn,
    `select * from nexus_receipts order by recorded_at desc limit ${Math.min(Math.max(limit, 1), 200)}`
  );
  return Array.isArray(rows) ? rows : [];
}

export type ChainTotal = {
  chain: string;
  receipts: number;
  quoted_usd: number;
  realized_usd: number;
  fees_usd: number;
  drift_usd: number;
};

const num = (value: unknown) => {
  const n = Number(value);
  return value == null || !Number.isFinite(n) ? 0 : n;
};

export async function reconcile(conn: Conn, persist = true) {
  const rows = await sql(
    conn,
    `select chain,
       count(*)::int as receipts,
       coalesce(sum(quoted_profit_usd), 0)::float8 as quoted_usd,
       coalesce(sum(realized_profit_usd), 0)::float8 as realized_usd,
       coalesce(sum(coalesce(gas_usd,0) + coalesce(swap_fees_usd,0) + coalesce(loan_fee_usd,0)), 0)::float8 as fees_usd
     from nexus_receipts
     group by chain
     order by chain`
  );

  const chains: ChainTotal[] = (Array.isArray(rows) ? rows : []).map((row: any) => ({
    chain: String(row.chain),
    receipts: num(row.receipts),
    quoted_usd: num(row.quoted_usd),
    realized_usd: num(row.realized_usd),
    fees_usd: num(row.fees_usd),
    drift_usd: num(row.realized_usd) - num(row.quoted_usd),
  }));

  const totals = chains.reduce(
    (acc, row) => ({
      receipts: acc.receipts + row.receipts,
      quoted_usd: acc.quoted_usd + row.quoted_usd,
      realized_usd: acc.realized_usd + row.realized_usd,
      fees_usd: acc.fees_usd + row.fees_usd,
      drift_usd: acc.drift_usd + row.drift_usd,
    }),
    { receipts: 0, quoted_usd: 0, realized_usd: 0, fees_usd: 0, drift_usd: 0 }
  );

  if (persist && chains.length) {
    const values = chains
      .map(
        (row) =>
          `(${lit(row.chain)}, ${lit(row.receipts)}, ${lit(row.quoted_usd)}, ${lit(row.realized_usd)}, ${lit(
            row.fees_usd
          )}, ${lit(row.drift_usd)})`
      )
      .join(', ');
    await sql(
      conn,
      `insert into nexus_reconciliation (chain, receipts, quoted_usd, realized_usd, fees_usd, drift_usd)
       values ${values}`
    );
  }

  return { chains, totals };
}

export async function logRun(
  conn: Conn,
  run: { actor_email: string; stages: unknown; blocked_at: string | null; receipts_synced: number; note: string }
) {
  const stages = JSON.stringify(run.stages).replace(/'/g, "''");
  await sql(
    conn,
    `insert into nexus_supervisor_runs (actor_email, stages, blocked_at, receipts_synced, note)
     values (${lit(run.actor_email)}, '${stages}'::jsonb, ${lit(run.blocked_at)}, ${lit(run.receipts_synced)}, ${lit(
      run.note
    )})`
  ).catch(() => null);
}