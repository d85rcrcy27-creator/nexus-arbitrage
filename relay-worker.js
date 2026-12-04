// Relay for the three exchanges whose APIs refuse this app's server region.
// Deploy on Cloudflare Workers (free tier is enough):
//
//   npm create cloudflare@latest funding-relay -- --type=hello-world
//   # replace src/index.js with this file
//   npx wrangler secret put RELAY_TOKEN     # paste any long random string
//   npx wrangler deploy
//
// Then save two secrets in the app's Secrets page:
//   RELAY_BASE_URL = https://funding-relay.<your-subdomain>.workers.dev
//   RELAY_TOKEN    = the same string you gave wrangler
//
// Only these six hosts are ever forwarded, so the worker cannot be used as an open proxy.

const ALLOWED = [
  'https://fapi.binance.com',
  'https://fapi1.binance.com',
  'https://fapi2.binance.com',
  'https://api.bybit.com',
  'https://api.bytick.com',
  'https://api.bitget.com',
];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method !== 'GET') {
      return new Response('method not allowed', { status: 405 });
    }

    // Fail closed: an absent Worker secret must never disable relay authentication.
    if (typeof env.RELAY_TOKEN !== 'string' || env.RELAY_TOKEN.length === 0) {
      return new Response('relay authentication is not configured', { status: 503 });
    }

    if (request.headers.get('x-relay-token') !== env.RELAY_TOKEN) {
      return new Response('forbidden', { status: 403 });
    }

    const target = url.searchParams.get('url');
    if (!target) return new Response('missing url parameter', { status: 400 });

    let upstream;
    try {
      upstream = new URL(target);
    } catch {
      return new Response('invalid url', { status: 400 });
    }

    if (!ALLOWED.includes(upstream.origin)) {
      return new Response('host not allowed', { status: 400 });
    }

    const res = await fetch(upstream.toString(), {
      headers: { accept: 'application/json', 'user-agent': 'funding-scanner-relay/1.0' },
      cf: { cacheTtl: 10 },
    });

    return new Response(res.body, {
      status: res.status,
      headers: {
        'content-type': res.headers.get('content-type') || 'application/json',
        'cache-control': 'no-store',
      },
    });
  },
};
