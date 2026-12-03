// Coinbase CDP adapter, limited to reading non-custodial wallet inventory.
// Nothing here signs or submits a transaction: an operator signs every plan in their own wallet.
import { secrets } from 'base44:runtime';
import { ledgerConn } from './nexusLedger.ts';

const HOST = 'api.cdp.coinbase.com';

const read = (name: string) => {
  try {
    return secrets.get(name) || null;
  } catch {
    return null;
  }
};

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromB64 = (value: string) => {
  const normalised = value.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalised + '='.repeat((4 - (normalised.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

// --- key material -----------------------------------------------------------
// A CDP key arrives either as the downloaded JSON file ({"name": "...", "privateKey": "..."}),
// as "name:privateKey", or as the raw private key with the name in CDP_API_KEY_ID.

function derLength(length: number): number[] {
  if (length < 0x80) return [length];
  const bytes: number[] = [];
  let value = length;
  while (value > 0) {
    bytes.unshift(value & 0xff);
    value >>= 8;
  }
  return [0x80 | bytes.length, ...bytes];
}

const tlv = (tag: number, body: number[]) => [tag, ...derLength(body.length), ...body];

const P256_ALGORITHM = [
  0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01,
  0x07,
];

// WebCrypto wants PKCS8; the portal also hands out SEC1 ("BEGIN EC PRIVATE KEY").
function sec1ToPkcs8(sec1: Uint8Array) {
  const body = [0x02, 0x01, 0x00, ...P256_ALGORITHM, ...tlv(0x04, Array.from(sec1))];
  return Uint8Array.from(tlv(0x30, body));
}

function keyDer(value: string) {
  const text = value.trim();
  const pem = text.match(/-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/);
  if (!pem) return fromB64(text.replace(/\s+/g, ''));
  const der = fromB64(pem[2].replace(/\s+/g, ''));
  return /EC PRIVATE KEY/.test(pem[1]) ? sec1ToPkcs8(der) : der;
}

function parseKeyMaterial(raw: string): { keyId: string | null; keySecret: string | null } {
  const text = raw.trim();
  if (text.startsWith('{')) {
    try {
      const json = JSON.parse(text);
      const keyId = json.name || json.id || json.apiKeyId || json.keyId || null;
      const keySecret = json.privateKey || json.private_key || json.secret || json.apiKeySecret || null;
      if (keySecret) return { keyId, keySecret: String(keySecret) };
    } catch {
      // not JSON, fall through
    }
  }
  const pair = text.match(/^([^\s:|]+)\s*[|:]\s*(-----BEGIN[\s\S]+)$/);
  if (pair) return { keyId: pair[1], keySecret: pair[2] };
  return { keyId: null, keySecret: text };
}

// WebCrypto returns a DER signature; JWS needs raw r||s.
function derToRaw(signature: Uint8Array) {
  let offset = 2;
  if (signature[1] & 0x80) offset += signature[1] & 0x7f;
  if (signature[offset] !== 0x02) throw new Error('Unexpected signature format');
  const rLength = signature[offset + 1];
  const r = signature.slice(offset + 2, offset + 2 + rLength);
  offset = offset + 2 + rLength;
  if (signature[offset] !== 0x02) throw new Error('Unexpected signature format');
  const sLength = signature[offset + 1];
  const s = signature.slice(offset + 2, offset + 2 + sLength);

  const trim = (part: Uint8Array) => {
    let i = 0;
    while (i < part.length - 32 && part[i] === 0) i += 1;
    return part.slice(i);
  };

  const out = new Uint8Array(64);
  const rTrimmed = trim(r);
  const sTrimmed = trim(s);
  out.set(rTrimmed, 32 - rTrimmed.length);
  out.set(sTrimmed, 64 - sTrimmed.length);
  return out;
}

export type JwtAlg = 'EdDSA' | 'ES256';

const ED25519_PKCS8_PREFIX = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];

const hexBytes = (value: string) => Uint8Array.from(value.match(/../g)?.map((pair) => parseInt(pair, 16)) || []);

// A raw 32-byte key can arrive in hex or base64 (the CDP portal's Ed25519 key is base64, and its
// 64-byte form carries the public half after the seed). The same bytes are also readable as a
// P-256 scalar, so both import paths exist and the caller keeps whichever CDP accepts.
function rawSeed(value: string): Uint8Array | null {
  const text = value.trim();
  if (/^[0-9a-fA-F]{64}$/.test(text)) return hexBytes(text);
  if (/^[0-9a-fA-F]{128}$/.test(text)) return hexBytes(text).slice(0, 32);
  try {
    const bytes = fromB64(text);
    if (bytes.length === 32) return bytes;
    if (bytes.length === 64) return bytes.slice(0, 32);
  } catch {
    return null;
  }
  return null;
}

async function signingKey(alg: JwtAlg, secret: string) {
  const text = secret.trim();
  const seed = rawSeed(text);

  if (seed) {
    if (alg === 'EdDSA') {
      return crypto.subtle.importKey(
        'pkcs8',
        Uint8Array.from([...ED25519_PKCS8_PREFIX, ...seed]),
        { name: 'Ed25519' },
        false,
        ['sign']
      );
    }
    const sec1 = Uint8Array.from([
      0x30, 0x31, 0x02, 0x01, 0x01, 0x04, 0x20, ...seed, 0xa0, 0x0a, 0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07,
    ]);
    return crypto.subtle.importKey('pkcs8', sec1ToPkcs8(sec1), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  }

  let der: Uint8Array;
  try {
    der = keyDer(text);
  } catch {
    throw new Error('The CDP signer is not a readable private key. Paste the downloaded CDP key file.');
  }
  try {
    return await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  } catch {
    throw new Error('The CDP signer is not an ECDSA P-256 key. Create an ECDSA key in the CDP portal.');
  }
}

const randomHex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

export async function cdpJwt(method: string, path: string, keyId: string, keySecret: string, alg: JwtAlg = 'ES256') {
  const now = Math.floor(Date.now() / 1000);
  // CDP expects a fresh nonce in the header of every request token.
  const header = { alg, kid: keyId, nonce: randomHex(16) };
  const payload = {
    sub: keyId,
    iss: 'cdp',
    aud: ['cdp_service'],
    nbf: now,
    exp: now + 120,
    uri: `${method} ${HOST}${path}`,
  };

  const encoder = new TextEncoder();
  const unsigned = `${b64url(encoder.encode(JSON.stringify(header)))}.${b64url(
    encoder.encode(JSON.stringify(payload))
  )}`;
  const key = await signingKey(alg, keySecret);
  let raw: Uint8Array;
  if (alg === 'EdDSA') {
    raw = new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, key, encoder.encode(unsigned)));
  } else {
    const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(unsigned)));
    // WebCrypto returns DER here, but a raw r||s pair is passed through untouched.
    raw = signature.length === 64 ? signature : derToRaw(signature);
  }
  return `${unsigned}.${b64url(raw)}`;
}

export type CdpConfig = { keyId: string | null; keySecret: string | null; walletSecret: string | null };

export function cdpConfig(): CdpConfig {
  const combined = read('CDP_API_KEY_SECRET') || read('CDP_API_KEY') || read('COINBASE_CDP_API_KEY');
  const parsed = combined ? parseKeyMaterial(combined) : { keyId: null, keySecret: null };
  return {
    keyId: read('CDP_API_KEY_ID') || parsed.keyId,
    keySecret: parsed.keySecret,
    walletSecret: read('CDP_WALLET_SECRET'),
  };
}

// The signer can live in the Supabase project instead of the app's own secrets.
let secretCache: { at: number; values: Record<string, string> } | null = null;
let resolved: { at: number; config: CdpConfig } | null = null;
const CACHE_MS = 5 * 60 * 1000;

async function supabaseSecrets(base44: any): Promise<Record<string, string>> {
  if (secretCache && Date.now() - secretCache.at < CACHE_MS) return secretCache.values;
  const conn = await ledgerConn(base44);
  const res = await fetch(`https://api.supabase.com/v1/projects/${conn.ref}/secrets`, {
    headers: { Authorization: `Bearer ${conn.token}` },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`Could not read the Supabase secrets (${res.status}).`);
  const rows = await res.json();
  const values: Record<string, string> = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row?.name && typeof row.value === 'string') values[row.name] = row.value;
  }
  secretCache = { at: Date.now(), values };
  return values;
}

// App secrets win; otherwise the signer is read from the Supabase project (CDP_SDK_SIGNER).
export async function resolveCdpConfig(base44: any): Promise<CdpConfig> {
  const local = cdpConfig();
  if (local.keySecret) return local;
  if (resolved && Date.now() - resolved.at < CACHE_MS) return resolved.config;

  let remote: Record<string, string> = {};
  try {
    remote = await supabaseSecrets(base44);
  } catch {
    return local;
  }

  const parsed = parseKeyMaterial(remote.CDP_SDK_SIGNER || remote.CDP_API_KEY_SECRET || '');
  // The operator's own key name is used as stored; CDP decides whether it is valid.
  const named = [remote.CDP_API_KEY_ID, remote.CDP_API_KEY_NAME, remote.COINBASE_API_KEY].find(
    (value) => typeof value === 'string' && value.trim().length > 8
  );
  const keySecret = parsed.keySecret || null;
  const candidate = parsed.keyId || named || null;
  const config: CdpConfig = {
    // The key name is sent in the token header, so it must never be the private key itself.
    keyId: candidate && candidate !== keySecret ? candidate : null,
    keySecret,
    walletSecret: remote.CDP_WALLET_SECRET || null,
  };
  if (config.keySecret) resolved = { at: Date.now(), config };
  return config;
}

let workingAlg: JwtAlg | null = null;

export async function cdpRequest(method: string, path: string, body?: unknown, base44?: any) {
  const cfg = base44 ? await resolveCdpConfig(base44) : cdpConfig();
  if (!cfg.keyId || !cfg.keySecret || cfg.keyId === cfg.keySecret) {
    return { ok: false, status: 0, code: 'credentials_required' as const, data: null };
  }

  const algs: JwtAlg[] = workingAlg ? [workingAlg] : ['EdDSA', 'ES256'];
  let last: { ok: boolean; status: number; code: 'ok' | 'error'; data: any } | null = null;

  for (const alg of algs) {
    let jwt: string;
    try {
      jwt = await cdpJwt(method, path, cfg.keyId, cfg.keySecret, alg);
    } catch (error) {
      last = { ok: false, status: 0, code: 'error', data: { message: (error as Error).message } };
      continue;
    }

    const res = await fetch(`https://${HOST}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${jwt}`,
        'Content-Type': 'application/json',
        ...(cfg.walletSecret && method !== 'GET' ? { 'X-Wallet-Auth': cfg.walletSecret } : {}),
      },
      body: body == null ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { raw: text.slice(0, 240) };
    }

    last = { ok: res.ok, status: res.status, code: res.ok ? 'ok' : 'error', data };
    if (res.ok || res.status !== 401) {
      workingAlg = alg;
      return last;
    }
  }

  return last || { ok: false, status: 0, code: 'error' as const, data: { message: 'The CDP signer could not be used.' } };
}

export type WalletInventory = {
  status: 'ready' | 'credentials_required' | 'error';
  detail: string;
  accounts: { address: string; name: string | null }[];
};

// Read-only inventory of the CDP non-custodial EVM accounts backing this project.
export async function listNonCustodialWallets(base44?: any): Promise<WalletInventory> {
  const cfg = base44 ? await resolveCdpConfig(base44) : cdpConfig();

  if (!cfg.keySecret) {
    return {
      status: 'credentials_required',
      detail:
        'Optional: store the CDP signer as CDP_SDK_SIGNER in the Supabase project, or add CDP_API_KEY_SECRET on the dashboard Secrets page.',
      accounts: [],
    };
  }

  if (!cfg.keyId || cfg.keyId === cfg.keySecret) {
    return {
      status: 'credentials_required',
      detail:
        'The CDP signer is stored but its key name is missing. Add the CDP API key name (organizations/.../apiKeys/...) from the CDP portal, separate from the private key.',
      accounts: [],
    };
  }

  const res = await cdpRequest('GET', '/platform/v2/evm/accounts?pageSize=20', undefined, base44);
  if (!res.ok) {
    const reason = res.data?.errorMessage || res.data?.message || res.data?.raw || `HTTP ${res.status}`;
    return { status: 'error', detail: `CDP rejected the read: ${String(reason).slice(0, 180)}`, accounts: [] };
  }

  const list = res.data?.accounts || res.data?.data || [];
  const accounts = (Array.isArray(list) ? list : [])
    .map((row: any) => ({ address: row?.address, name: row?.name ?? null }))
    .filter((row: any) => typeof row.address === 'string' && row.address.startsWith('0x'));

  return {
    status: 'ready',
    detail: accounts.length
      ? `${accounts.length} non-custodial EVM account${accounts.length === 1 ? '' : 's'} readable.`
      : 'No non-custodial EVM accounts yet. Create one in the CDP portal.',
    accounts,
  };
}