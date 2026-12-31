module.exports = async function handler(req, res) {
  const configured = process.env.API_ORIGIN;
  if (!configured) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({ error: "API backend hali ulanmagan. Vercel Environment Variables bo‘limida API_ORIGIN sozlang." });
  }
  let origin;
  try {
    origin = new URL(configured);
    if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) throw new Error("Invalid API_ORIGIN");
  } catch {
    return res.status(500).json({ error: "API_ORIGIN noto‘g‘ri sozlangan." });
  }
  const path = Array.isArray(req.query.path) ? req.query.path.join("/") : String(req.query.path || "");
  const target = new URL("/api/" + path, origin.origin);
  for (const [key, value] of Object.entries(req.query || {})) {
    if (key !== "path" && value !== undefined) {
      for (const item of Array.isArray(value) ? value : [value]) target.searchParams.append(key, String(item));
    }
  }
  const headers = new Headers();
  for (const name of ["accept", "content-type", "cookie", "authorization"]) {
    if (req.headers[name]) headers.set(name, req.headers[name]);
  }
  if (process.env.APP_ORIGIN) headers.set("origin", process.env.APP_ORIGIN);
  headers.set("x-forwarded-host", req.headers.host || "");
  headers.set("x-forwarded-proto", "https");
  try {
    const init = { method: req.method, headers, redirect: "manual" };
    if (!["GET", "HEAD"].includes(req.method)) {
      if (Buffer.isBuffer(req.body)) init.body = req.body;
      else if (typeof req.body === "string") init.body = req.body;
      else if (req.body !== undefined) init.body = JSON.stringify(req.body);
      else {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        if (chunks.length) init.body = Buffer.concat(chunks);
      }
    }
    const upstream = await fetch(target, init);
    res.status(upstream.status);
    upstream.headers.forEach((value, key) => {
      if (!["transfer-encoding", "content-encoding", "connection", "set-cookie"].includes(key.toLowerCase())) res.setHeader(key, value);
    });
    if (typeof upstream.headers.getSetCookie === "function") {
      const cookies = upstream.headers.getSetCookie();
      if (cookies.length) res.setHeader("set-cookie", cookies);
    }
    const body = Buffer.from(await upstream.arrayBuffer());
    return res.send(body);
  } catch {
    return res.status(502).json({ error: "API backend bilan aloqa uzildi." });
  }
};
