const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store"
};

function configuredOrigin() {
  let value = "";
  try {
    value = Netlify.env.get("API_ORIGIN") || "";
  } catch {
    value = process.env.API_ORIGIN || "";
  }
  const origin = new URL(value);
  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    throw new Error("Invalid API_ORIGIN");
  }
  return origin.origin;
}

export default async function apiProxy(request) {
  let origin;
  try {
    origin = configuredOrigin();
  } catch {
    return new Response(
      JSON.stringify({ error: "API backend hali ulanmagan. API_ORIGIN sozlanishi kerak." }),
      { status: 503, headers: JSON_HEADERS }
    );
  }

  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, origin);
  const headers = new Headers(request.headers);

  for (const name of [
    "host",
    "content-length",
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
    "cf-connecting-ip",
    "cf-ray",
    "x-forwarded-for",
    "x-forwarded-host",
    "x-forwarded-proto"
  ]) {
    headers.delete(name);
  }

  headers.set("x-forwarded-host", incoming.host);
  headers.set("x-forwarded-proto", "https");

  const init = {
    method: request.method,
    headers,
    redirect: "manual"
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  try {
    const upstream = await fetch(target, init);
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set("cache-control", "no-store");
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders
    });
  } catch {
    return new Response(
      JSON.stringify({ error: "API serveriga ulanib bo‘lmadi." }),
      { status: 502, headers: JSON_HEADERS }
    );
  }
}

export const config = {
  path: "/api/*"
};
