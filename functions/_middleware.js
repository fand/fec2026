// Basic auth for the whole site. Credentials come from Pages secrets.
export async function onRequest({ request, env, next }) {
  const expected = "Basic " + btoa(`${env.BASIC_USER}:${env.BASIC_PASS}`);
  const got = request.headers.get("Authorization") ?? "";
  if (!env.BASIC_USER || !env.BASIC_PASS || !(await safeEqual(got, expected))) {
    return new Response("Unauthorized", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="fec2026", charset="UTF-8"' },
    });
  }
  return next();
}

async function safeEqual(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  return crypto.subtle.timingSafeEqual(ha, hb);
}
