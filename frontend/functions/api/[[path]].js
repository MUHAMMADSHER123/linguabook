const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

export async function onRequest({ request, env }) {
  let apiOrigin;
  try {
    apiOrigin = new URL(env.API_ORIGIN || '');
    if (apiOrigin.protocol !== 'https:' || apiOrigin.username || apiOrigin.password || apiOrigin.pathname !== '/' || apiOrigin.search || apiOrigin.hash) {
      throw new Error('Invalid API_ORIGIN');
    }
  } catch {
    return new Response(JSON.stringify({ error: 'API backend sozlanmagan.' }), { status: 503, headers: JSON_HEADERS });
  }

  const incoming = new URL(request.url);
  const target = new URL(`${incoming.pathname}${incoming.search}`, apiOrigin.origin);
  const headers = new Headers(request.headers);
  for (const name of ['host', 'content-length', 'cf-connecting-ip', 'cf-ray', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto']) {
    headers.delete(name);
  }
  headers.set('x-forwarded-host', incoming.host);
  headers.set('x-forwarded-proto', 'https');

  const init = { method: request.method, headers, redirect: 'manual' };
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body;

  try {
    const upstream = await fetch(target, init);
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set('cache-control', 'no-store');
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders
    });
  } catch {
    return new Response(JSON.stringify({ error: 'API serveriga ulanib bo‘lmadi.' }), { status: 502, headers: JSON_HEADERS });
  }
}
