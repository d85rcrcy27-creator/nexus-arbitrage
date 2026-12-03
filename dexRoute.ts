import { secrets } from 'base44:runtime';

// Shared DEX route primitives. Every quote here is a live provider response checked against the
// chain's own RPC (chain id, balance, allowance, gas headroom, simulation). Nothing in this module
// signs, sends, or prices an opportunity from a mark price.

export const CHAINS = {
  ethereum: { id: 1, rpcSecret: 'ETHEREUM_RPC_URL', fallback: 'https://ethereum-rpc.publicnode.com', explorer: 'https://etherscan.io', native: 'ETH' },
  bnb: { id: 56, rpcSecret: 'BNB_RPC_URL', fallback: 'https://bsc-rpc.publicnode.com', explorer: 'https://bscscan.com', native: 'BNB' },
  polygon: { id: 137, rpcSecret: 'POLYGON_RPC_URL', fallback: 'https://polygon-bor-rpc.publicnode.com', explorer: 'https://polygonscan.com', native: 'POL' },
  base: { id: 8453, rpcSecret: 'BASE_RPC_URL', fallback: 'https://mainnet.base.org', explorer: 'https://basescan.org', native: 'ETH' },
  arbitrum: { id: 42161, rpcSecret: 'ARBITRUM_RPC_URL', fallback: 'https://arb1.arbitrum.io/rpc', explorer: 'https://arbiscan.io', native: 'ETH' },
};

const LI_FI = 'https://li.quest/v1';
const PARASWAP = 'https://apiv5.paraswap.io';
const JUPITER = 'https://lite-api.jup.ag/swap/v1';
const SOLANA_FALLBACK = 'https://api.mainnet-beta.solana.com';
const NATIVE_PSEUDO = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';
const CATALOG_TTL_MS = 300000;
const catalogCache = new Map();

export const MIN_ROUTE_USD = 10;
export const MAX_ROUTE_USD = 250000;
export const MAX_SLIPPAGE = 0.02;
const MAX_PRICE_IMPACT = 0.03;

export const ok = (body) => ({ httpStatus: 200, body });
export const fail = (httpStatus, body) => ({ httpStatus, body });

export const isEvmAddress = (value) => /^0x[a-fA-F0-9]{40}$/.test(String(value || ''));
export const isSolanaAddress = (value) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(value || ''));
export const isNativeToken = (value) =>
  ['0x0000000000000000000000000000000000000000', '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'].includes(
    String(value || '').toLowerCase()
  );

const secretValue = (name, fallback) => {
  try {
    const value = secrets.get(name);
    return value ? String(value) : fallback;
  } catch {
    return fallback;
  }
};

export const rpcUrl = (chain) => secretValue(chain.rpcSecret, chain.fallback);
export const solanaRpcUrl = () => secretValue('SOLANA_RPC_URL', SOLANA_FALLBACK);

// Public RPCs answer 429 quickly, and one route check needs several reads. Stable reads are
// cached briefly and a throttled call is retried, so a scan does not burn the endpoint's budget.
const rpcCache = new Map();
const RPC_CACHE_TTL = { eth_chainId: 60000, eth_getBlockByNumber: 15000 };

export async function rpc(url, method, params = []) {
  const ttl = RPC_CACHE_TTL[method] || 0;
  const cacheKey = `${url}|${method}|${JSON.stringify(params)}`;
  if (ttl) {
    const hit = rpcCache.get(cacheKey);
    if (hit && Date.now() - hit.at < ttl) return hit.value;
  }

  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    let retryable = false;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(9000),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 429 || response.status >= 500) {
        retryable = true;
        lastError = new Error(data?.error?.message || `rpc_http_${response.status}`);
      } else if (!response.ok || data.error || data.result == null) {
        throw new Error(data?.error?.message || 'rpc_request_failed');
      } else {
        if (ttl) rpcCache.set(cacheKey, { at: Date.now(), value: data.result });
        return data.result;
      }
    } catch (error) {
      if (!retryable) throw error;
      lastError = error;
    }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
  }
  throw lastError || new Error('rpc_request_failed');
}

// One HTTP round trip for several reads. Public RPCs throttle per request, so batching a
// readiness check into a single POST keeps a scan inside the endpoint's budget.
export async function rpcBatch(url, calls) {
  const payload = calls.map((call, index) => ({
    jsonrpc: '2.0',
    id: index + 1,
    method: call.method,
    params: call.params || [],
  }));
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`rpc_http_${response.status}`);
  const data = await response.json().catch(() => null);
  if (!Array.isArray(data)) throw new Error('rpc_batch_rejected');
  const byId = new Map(data.map((entry) => [entry?.id, entry]));
  return calls.map((call, index) => {
    const entry = byId.get(index + 1);
    if (!entry || entry.error || entry.result == null) return null;
    return entry.result;
  });
}

export function parseUnits(value, decimals) {
  const text = String(value ?? '').trim();
  if (!/^\d+(\.\d+)?$/.test(text)) throw new Error('amount_must_be_a_positive_decimal');
  const [whole, fraction = ''] = text.split('.');
  if (fraction.length > decimals) throw new Error('amount_has_too_many_decimal_places');
  const raw =
    BigInt(whole) * 10n ** BigInt(decimals) +
    BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals) || '0');
  if (raw <= 0n) throw new Error('amount_must_be_positive');
  return raw.toString();
}

const padAddress = (value) => String(value).toLowerCase().replace(/^0x/, '').padStart(64, '0');

// Providers mix decimal and hex quantities; the RPC only accepts hex.
const toHexQuantity = (value) => {
  const text = String(value ?? '');
  if (/^0x[0-9a-fA-F]+$/.test(text)) return text;
  if (/^\d+$/.test(text)) return '0x' + BigInt(text).toString(16);
  return null;
};

export async function tokenCatalog(chainKey) {
  const cached = catalogCache.get(chainKey);
  if (cached && Date.now() - cached.at < CATALOG_TTL_MS) return cached.tokens;

  const chain = CHAINS[chainKey];
  const key = chainKey === 'solana' ? 'SOL' : String(chain.id);
  const response = await fetch(`${LI_FI}/tokens?chains=${encodeURIComponent(key)}`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`token_catalog_http_${response.status}`);

  const groups = data?.tokens || {};
  const rows = Array.isArray(groups[key])
    ? groups[key]
    : Object.values(groups)
        .flat()
        .filter((token) =>
          chainKey === 'solana'
            ? Number(token.chainId) === 1151111081099710
            : Number(token.chainId) === chain.id
        );

  const seen = new Set();
  const tokens = rows
    .filter((token) => {
      const address = String(token.address || '');
      if (!address || seen.has(address.toLowerCase()) || !Number.isInteger(Number(token.decimals))) return false;
      if (chainKey !== 'solana' && !isEvmAddress(address) && !isNativeToken(address)) return false;
      seen.add(address.toLowerCase());
      return true;
    })
    .sort((a, b) => {
      const stable = (token) =>
        (token.tags || []).includes('stablecoin') ||
        ['USDC', 'USDT', 'DAI'].includes(String(token.symbol).toUpperCase())
          ? 0
          : 1;
      return stable(a) - stable(b) || String(a.symbol).localeCompare(String(b.symbol));
    });

  catalogCache.set(chainKey, { at: Date.now(), tokens });
  return tokens;
}

// The picker gets a small, safe subset: stables and majors first, flagged tokens removed,
// and only the fields the UI needs.
const MAJOR_SYMBOLS = new Set([
  'USDC', 'USDT', 'DAI', 'WETH', 'ETH', 'WBTC', 'ARB', 'LINK', 'UNI', 'GMX', 'PENDLE', 'MAGIC', 'FRAX', 'LUSD', 'WSTETH', 'RETH',
]);

export function uiTokenList(tokens) {
  const rank = (token) => {
    const symbol = String(token.symbol || '').toUpperCase();
    if (['USDC', 'USDT', 'DAI'].includes(symbol)) return 0;
    if (MAJOR_SYMBOLS.has(symbol)) return 1;
    return 2;
  };
  return tokens
    .filter((token) => token.verificationStatus !== 'flagged')
    .sort((a, b) => rank(a) - rank(b) || String(a.symbol).localeCompare(String(b.symbol)))
    .slice(0, 300)
    .map((token) => ({
      address: token.address,
      symbol: String(token.symbol || '').trim(),
      decimals: token.decimals,
    }));
}

export async function checkEvmRpc(chainKey) {
  const chain = CHAINS[chainKey];
  if (!chain) throw new Error('unsupported_chain');
  const url = rpcUrl(chain);
  const actual = await rpc(url, 'eth_chainId', []);
  const expected = '0x' + chain.id.toString(16);
  if (String(actual).toLowerCase() !== expected) throw new Error('rpc_chain_mismatch');
  return { url, chainId: chain.id, chainIdHex: actual };
}

export async function checkSolanaRpc() {
  const url = solanaRpcUrl();
  const health = await rpc(url, 'getHealth', []);
  if (health !== 'ok') throw new Error('solana_rpc_unhealthy');
  return { url, health };
}

const sumUsd = (rows) => {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return null;
  const total = list.reduce((sum, row) => sum + Number(row.amountUSD || 0), 0);
  return Number.isFinite(total) ? total : null;
};

// LI.FI returns the swap calldata plus USD values for both sides of the route.
async function lifiQuote({ chainKey, wallet, fromToken, toToken, amountRaw, slippagePct }) {
  const chain = CHAINS[chainKey];
  const params = new URLSearchParams({
    fromChain: String(chain.id),
    toChain: String(chain.id),
    fromToken: fromToken.address,
    toToken: toToken.address,
    fromAmount: amountRaw,
    fromAddress: wallet,
    toAddress: wallet,
    allowBridges: 'none',
    slippage: String(slippagePct),
    slippageScope: 'route',
    maxPriceImpact: String(MAX_PRICE_IMPACT),
    integrator: 'nexus-arbitrage',
  });

  let response;
  try {
    response = await fetch(`${LI_FI}/quote?${params.toString()}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    return { providerFailed: true, error: 'lifi_unreachable', detail: String(error?.message || error) };
  }
  const quote = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      providerFailed: true,
      error: response.status === 429 ? 'lifi_rate_limited' : 'lifi_quote_failed',
      providerStatus: response.status,
      detail: quote?.message || quote?.error || null,
    };
  }

  const tx = quote?.transactionRequest;
  if (!tx?.to || !isEvmAddress(tx.to) || !String(tx.data || '').startsWith('0x')) {
    return { providerFailed: true, error: 'lifi_quote_missing_transaction_request' };
  }
  if (Number(quote.action?.fromChainId) !== chain.id || Number(quote.action?.toChainId) !== chain.id) {
    return { providerFailed: true, error: 'cross_chain_route_rejected' };
  }
  if ((quote.includedSteps || []).some((step) => step.type !== 'swap')) {
    return { providerFailed: true, error: 'non_swap_step_rejected' };
  }
  if (String(tx.from || wallet).toLowerCase() !== wallet.toLowerCase() || Number(tx.chainId) !== chain.id) {
    return { providerFailed: true, error: 'transaction_sender_or_chain_mismatch' };
  }

  const estimate = quote.estimate || {};
  return {
    providerFailed: false,
    tool: quote.tool || 'LI.FI',
    provider: 'LI.FI',
    quoteId: quote.id || null,
    estimate,
    transactionRequest: tx,
    approvalAddress: estimate.approvalAddress || null,
    gasUsd: sumUsd(estimate.gasCosts),
    feeUsd: sumUsd(estimate.feeCosts),
  };
}

// Paraswap's public API needs no key, so it carries the route when LI.FI is rate limited.
// Our own balance, allowance, gas and simulation checks run on the returned calldata either way.
async function paraswapQuote({ chainKey, wallet, fromToken, toToken, amountRaw }) {
  const chain = CHAINS[chainKey];
  const src = isNativeToken(fromToken.address) ? NATIVE_PSEUDO : fromToken.address;
  const dest = isNativeToken(toToken.address) ? NATIVE_PSEUDO : toToken.address;

  let priceResponse;
  try {
    priceResponse = await fetch(
      `${PARASWAP}/prices/?srcToken=${src}&destToken=${dest}&amount=${amountRaw}&side=SELL&network=${chain.id}&srcDecimals=${fromToken.decimals}&destDecimals=${toToken.decimals}`,
      { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) }
    );
  } catch (error) {
    return { providerFailed: true, error: 'paraswap_unreachable', detail: String(error?.message || error) };
  }
  const priceBody = await priceResponse.json().catch(() => ({}));
  const priceRoute = priceBody?.priceRoute;
  if (!priceResponse.ok || !priceRoute?.destAmount) {
    return {
      providerFailed: true,
      error: priceResponse.status === 429 ? 'paraswap_rate_limited' : 'paraswap_quote_failed',
      providerStatus: priceResponse.status,
      detail: priceBody?.error || null,
    };
  }
  if (priceRoute.maxImpactReached === true) {
    return { providerFailed: true, error: 'price_impact_above_limit' };
  }

  let txBody;
  try {
    const txResponse = await fetch(`${PARASWAP}/transactions/${chain.id}?ignoreChecks=true`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        srcToken: src,
        destToken: dest,
        srcAmount: String(amountRaw),
        destAmount: priceRoute.destAmount,
        userAddress: wallet,
        priceRoute,
      }),
      signal: AbortSignal.timeout(20000),
    });
    txBody = await txResponse.json().catch(() => ({}));
    if (!txResponse.ok) {
      return {
        providerFailed: true,
        error: 'paraswap_transaction_build_failed',
        providerStatus: txResponse.status,
        detail: txBody?.error || null,
      };
    }
  } catch (error) {
    return { providerFailed: true, error: 'paraswap_unreachable', detail: String(error?.message || error) };
  }

  if (!txBody?.to || !isEvmAddress(txBody.to) || !String(txBody.data || '').startsWith('0x')) {
    return { providerFailed: true, error: 'paraswap_returned_no_calldata' };
  }

  const gasUsd = Number(priceRoute.gasCostUSD);
  return {
    providerFailed: false,
    tool: 'Paraswap',
    provider: 'Paraswap',
    quoteId: null,
    estimate: {
      fromAmount: String(priceRoute.srcAmount || amountRaw),
      toAmount: String(priceRoute.destAmount),
      toAmountMin: String(priceRoute.destAmountAfterFee || priceRoute.destAmount),
      fromAmountUSD: priceRoute.srcUSD,
      toAmountUSD: priceRoute.destUSD,
      approvalAddress: priceRoute.tokenTransferProxy,
    },
    transactionRequest: {
      from: wallet,
      to: txBody.to,
      data: txBody.data,
      value: toHexQuantity(txBody.value) || '0x0',
      chainId: chain.id,
      ...(toHexQuantity(txBody.gas) ? { gasLimit: toHexQuantity(txBody.gas) } : {}),
      ...(toHexQuantity(txBody.gasPrice) ? { gasPrice: toHexQuantity(txBody.gasPrice) } : {}),
    },
    approvalAddress: priceRoute.tokenTransferProxy || null,
    gasUsd: Number.isFinite(gasUsd) ? gasUsd : null,
    feeUsd: null,
  };
}

// One live same-chain swap quote, optionally checked against the wallet and chain state.
// checkWallet=false is used for a leg that cannot be simulated before the other one runs.
export async function evmSwapCheck({
  chainKey,
  wallet,
  fromToken,
  toToken,
  amountRaw,
  slippage = 0.005,
  checkWallet = true,
}) {
  const chain = CHAINS[chainKey];
  if (!chain) return { status: 'quote_failed', error: 'unsupported_chain' };
  if (!isEvmAddress(wallet)) return { status: 'quote_failed', error: 'valid_evm_wallet_required' };

  const slippagePct = Math.max(0.001, Math.min(MAX_SLIPPAGE, Number(slippage) || 0.005));
  const args = { chainKey, wallet, fromToken, toToken, amountRaw, slippagePct };

  let quote = await lifiQuote(args);
  let providerNote = null;
  if (quote.providerFailed) {
    providerNote = `${quote.provider}: ${quote.error}${quote.detail ? ` (${quote.detail})` : ''}`;
    quote = await paraswapQuote(args);
  }
  if (quote.providerFailed) {
    return {
      status: 'quote_failed',
      error: quote.error,
      providerStatus: quote.providerStatus,
      detail: quote.detail || providerNote,
    };
  }

  const base = {
    tool: quote.tool,
    provider: quote.provider,
    quoteId: quote.quoteId,
    estimate: quote.estimate,
    transactionRequest: quote.transactionRequest,
    approvalAddress: quote.approvalAddress,
    gasUsd: quote.gasUsd,
    feeUsd: quote.feeUsd,
    slippage: slippagePct,
    fallbackNote: providerNote,
  };

  if (!checkWallet) return { status: 'quoted', ...base };

  // A throttled or unreachable RPC is not a broken route: report it as its own state so the caller
  // can retry instead of recording a rejection that never happened.
  let rpcInfo;
  try {
    rpcInfo = await checkEvmRpc(chainKey);
  } catch (error) {
    return { status: 'rpc_unavailable', error: String(error?.message || error), ...base };
  }
  const amountBI = BigInt(amountRaw);

  let nativeBalanceHex;
  let balance;
  let allowance = null;
  let approvalRequired = false;
  try {
    nativeBalanceHex = await rpc(rpcInfo.url, 'eth_getBalance', [wallet, 'latest']);
    if (isNativeToken(fromToken.address)) {
      balance = BigInt(nativeBalanceHex);
    } else {
      const data = '0x70a08231' + padAddress(wallet);
      balance = BigInt(await rpc(rpcInfo.url, 'eth_call', [{ to: fromToken.address, data }, 'latest']));
    }
  } catch (error) {
    return { status: 'rpc_unavailable', error: String(error?.message || error), ...base };
  }
  if (balance < amountBI) return { status: 'insufficient_balance', balance: balance.toString(), ...base };

  if (!isNativeToken(fromToken.address)) {
    if (!isEvmAddress(base.approvalAddress)) {
      return { status: 'quote_failed', error: 'quote_missing_approval_address' };
    }
    try {
      const data = '0xdd62ed3e' + padAddress(wallet) + padAddress(base.approvalAddress);
      allowance = BigInt(await rpc(rpcInfo.url, 'eth_call', [{ to: fromToken.address, data }, 'latest']));
    } catch (error) {
      return { status: 'rpc_unavailable', error: String(error?.message || error), ...base };
    }
    approvalRequired = allowance < amountBI;
  }
  if (approvalRequired) return { status: 'approval_required', allowance: allowance.toString(), ...base };

  const tx = base.transactionRequest;

  let gasEstimate;
  let gasPrice;
  let gasUsd = base.gasUsd;
  try {
    // A provider's own gas price can sit below the chain's current base fee, which reverts the
    // simulation before the route is even judged. Price the call from the chain itself and keep
    // whichever number is higher, then scale the provider's USD gas figure to that price.
    const latestBlock = await rpc(rpcInfo.url, 'eth_getBlockByNumber', ['latest', false]).catch(() => null);
    const baseFee = BigInt(latestBlock?.baseFeePerGas || 0);
    const floor = baseFee > 0n ? (baseFee * 5n) / 4n : BigInt(await rpc(rpcInfo.url, 'eth_gasPrice', []).catch(() => 0));
    const providerPrice = BigInt(tx.maxFeePerGas || tx.gasPrice || 0);
    gasPrice = [providerPrice, floor].reduce((max, value) => (value > max ? value : max), 0n);
    if (gasPrice <= 0n) throw new Error('gas_price_unavailable');

    const txForRpc = {
      from: wallet,
      to: tx.to,
      data: tx.data,
      value: toHexQuantity(tx.value) || '0x0',
      ...(tx.gasLimit ? { gas: tx.gasLimit } : {}),
      gasPrice: `0x${gasPrice.toString(16)}`,
    };

    gasEstimate = BigInt(await rpc(rpcInfo.url, 'eth_estimateGas', [txForRpc]));
    const nativeBalance = BigInt(nativeBalanceHex);
    const gasCost = gasEstimate * gasPrice;
    if (nativeBalance < (gasCost * 12n) / 10n + (isNativeToken(fromToken.address) ? amountBI : 0n)) {
      return {
        status: 'insufficient_native_gas',
        gas: { estimateWei: gasEstimate.toString(), priceWei: gasPrice.toString(), costWei: gasCost.toString() },
        ...base,
      };
    }
    await rpc(rpcInfo.url, 'eth_call', [txForRpc, 'latest']);
  } catch (error) {
    return { status: 'simulation_failed', error: String(error?.message || error), ...base };
  }

  if (Number.isFinite(gasUsd)) {
    const providerPrice = BigInt(tx.maxFeePerGas || tx.gasPrice || 0);
    if (providerPrice > 0n) gasUsd = (gasUsd * Number(gasPrice)) / Number(providerPrice);
  }

  return {
    status: 'ready',
    gas: {
      estimateWei: gasEstimate.toString(),
      priceWei: gasPrice.toString(),
      costWei: (gasEstimate * gasPrice).toString(),
    },
    ...base,
    gasUsd: Number.isFinite(gasUsd) ? gasUsd : null,
  };
}

// Solana: Jupiter's keyless lite API returns a quote, then an unsigned transaction the RPC
// simulates. The wallet signs it; nothing here submits.
export async function solanaSwapCheck({ wallet, fromMint, toMint, amountRaw, slippageBps = 50 }) {
  if (!isSolanaAddress(wallet) || !isSolanaAddress(fromMint) || !isSolanaAddress(toMint)) {
    return fail(400, { error: 'valid_solana_wallet_and_mints_required' });
  }
  if (!/^\d+$/.test(String(amountRaw)) || BigInt(amountRaw) <= 0n) {
    return fail(400, { error: 'amount_must_be_raw_positive_integer' });
  }

  const rpcInfo = await checkSolanaRpc();
  const quoteParams = new URLSearchParams({
    inputMint: fromMint,
    outputMint: toMint,
    amount: String(amountRaw),
    slippageBps: String(Math.min(200, Math.max(1, Number(slippageBps) || 50))),
    restrictIntermediateTokens: 'true',
  });
  const quoteRes = await fetch(`${JUPITER}/quote?${quoteParams.toString()}`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  const quote = await quoteRes.json().catch(() => ({}));
  if (!quoteRes.ok) {
    return fail(quoteRes.status === 429 ? 503 : 502, {
      error: quoteRes.status === 429 ? 'jupiter_rate_limited' : 'jupiter_quote_failed',
      provider_status: quoteRes.status,
      detail: quote?.error || null,
    });
  }
  if (!quote?.outAmount) return fail(409, { error: 'jupiter_returned_no_output_amount' });

  const swapRes = await fetch(`${JUPITER}/swap`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey: wallet,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const swap = await swapRes.json().catch(() => ({}));
  if (!swapRes.ok || !swap?.swapTransaction) {
    return fail(502, { error: 'jupiter_swap_build_failed', detail: swap?.error || null });
  }

  const simulation = await rpc(rpcInfo.url, 'simulateTransaction', [
    swap.swapTransaction,
    { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' },
  ]);
  if (simulation?.value?.err) {
    return ok({
      status: 'simulation_failed',
      ready_to_sign: false,
      provider: 'Jupiter',
      error: simulation.value.err,
      logs: simulation.value.logs || [],
      estimate: { fromAmount: quote.inAmount, toAmount: quote.outAmount, toAmountMin: quote.otherAmountThreshold },
    });
  }

  return ok({
    status: 'ready_to_sign',
    ready_to_sign: true,
    execution: 'wallet_signature_required_then_jupiter_execute',
    provider: 'Jupiter',
    estimate: {
      fromAmount: quote.inAmount,
      toAmount: quote.outAmount,
      toAmountMin: quote.otherAmountThreshold,
      priceImpactPct: quote.priceImpactPct,
    },
    transaction: swap.swapTransaction,
    simulation: { unitsConsumed: simulation?.value?.unitsConsumed ?? null },
    rpc: { healthy: true },
  });
}

// Normalized entry point used by the getDexRoute function.
export async function quoteRoute(body) {
  const chainKey = String(body.chain || '');
  const action = String(body.action || 'quote');

  if (chainKey === 'solana') {
    if (action === 'health') return ok({ chain: chainKey, rpc: await checkSolanaRpc(), healthy: true });
    if (action === 'tokens') {
      const tokens = await tokenCatalog('solana');
      await checkSolanaRpc();
      return ok({
        chain: chainKey,
        tokenCount: tokens.length,
        tokens: uiTokenList(tokens),
        rpc: { healthy: true, chainId: null },
      });
    }
    return solanaSwapCheck({
      wallet: String(body.wallet || '').trim(),
      fromMint: String(body.fromToken || ''),
      toMint: String(body.toToken || ''),
      amountRaw: body.amount,
      slippageBps: Math.round((Number(body.slippage) || 0.005) * 10000),
    });
  }

  const chain = CHAINS[chainKey];
  if (!chain) return fail(400, { error: 'unsupported_chain' });

  if (action === 'health') {
    const info = await checkEvmRpc(chainKey);
    const gasPrice = await rpc(info.url, 'eth_gasPrice', []);
    return ok({
      chain: chainKey,
      rpc: { chainId: info.chainId, urlConfigured: true, gasPriceWei: gasPrice },
      healthy: true,
    });
  }

  if (action === 'tokens') {
    const tokens = await tokenCatalog(chainKey);
    await checkEvmRpc(chainKey);
    return ok({
      chain: chainKey,
      tokenCount: tokens.length,
      tokens: uiTokenList(tokens),
      rpc: { healthy: true, chainId: chain.id },
    });
  }

  const wallet = String(body.wallet || '').trim();
  if (!isEvmAddress(wallet)) return fail(400, { error: 'valid_evm_wallet_required' });

  const catalog = await tokenCatalog(chainKey);
  const from = catalog.find((token) => String(token.address).toLowerCase() === String(body.fromToken || '').toLowerCase());
  const to = catalog.find((token) => String(token.address).toLowerCase() === String(body.toToken || '').toLowerCase());
  if (!from || !to || from.address.toLowerCase() === to.address.toLowerCase()) {
    return fail(400, { error: 'tokens_must_be_selected_from_live_chain_catalog' });
  }

  let amountRaw;
  try {
    amountRaw = parseUnits(body.amount, Number(from.decimals));
  } catch (error) {
    return fail(400, { error: error.message });
  }

  const result = await evmSwapCheck({
    chainKey,
    wallet,
    fromToken: from,
    toToken: to,
    amountRaw,
    slippage: body.slippage,
    checkWallet: true,
  });

  const common = {
    chain: chainKey,
    chainId: chain.id,
    provider: result.provider || 'LI.FI',
    tool: result.tool,
    fromToken: from,
    toToken: to,
    estimate: result.estimate,
    approvalAddress: result.approvalAddress,
    transactionRequest: result.transactionRequest,
    rpc: { chainId: chain.id, healthy: true },
    fallbackNote: result.fallbackNote || null,
  };

  if (result.status === 'quote_failed') {
    return fail(result.providerStatus === 429 ? 503 : 502, {
      error: result.error,
      provider_status: result.providerStatus || null,
      detail: result.detail || null,
    });
  }
  if (result.status === 'rpc_unavailable') {
    return ok({
      status: 'rpc_unavailable',
      ready_to_sign: false,
      error: result.error,
      ...common,
      note: 'The chain RPC is throttling reads right now. Retry in a moment; no route was judged.',
    });
  }
  if (result.status === 'insufficient_balance') {
    return ok({ status: 'insufficient_token_balance', ready_to_sign: false, balance: result.balance, ...common });
  }
  if (result.status === 'approval_required') {
    return ok({
      status: 'approval_required',
      ready_to_sign: false,
      allowance: result.allowance,
      requiredAllowance: amountRaw,
      ...common,
      note: 'Approve only the exact input amount for the quoted spender, then request a fresh quote and simulation.',
    });
  }
  if (result.status === 'insufficient_native_gas') {
    return ok({ status: 'insufficient_native_gas', ready_to_sign: false, gas: result.gas, ...common });
  }
  if (result.status === 'simulation_failed') {
    return ok({ status: 'simulation_failed', ready_to_sign: false, error: result.error, ...common });
  }

  return ok({
    status: 'ready_to_sign',
    ready_to_sign: true,
    execution: 'wallet_signature_required',
    explorer: chain.explorer,
    gas: result.gas,
    quoteId: result.quoteId || null,
    ...common,
  });
}