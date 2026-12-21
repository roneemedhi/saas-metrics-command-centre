import test from "node:test";
import assert from "node:assert";
import { readFileSync, statSync } from "node:fs";
import { CONFIG } from "../src/logic.js";
import { SCHEMA_VERSION, escapeHtml, sanitizeState, migrateStored, serializeState,
         exportId, parseFeatureFlags, CircuitBreaker, fetchWithResilience, healthStatus } from "../src/engineering.js";
const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("headers enforce CSP and security controls without breaking admin-check", () => {
  const h = read("_headers");
  for (const s of ["Content-Security-Policy:", "Strict-Transport-Security:", "X-Content-Type-Options: nosniff",
                   "X-Frame-Options: DENY", "Referrer-Policy:", "Permissions-Policy:", "frame-ancestors 'none'",
                   "object-src 'none'", "Cache-Control: no-store"])
    assert.ok(h.includes(s), "missing " + s);
  const csp = h.split("\n").find(l => l.includes("Content-Security-Policy:"));
  assert.ok(csp.includes("script-src 'self' https://auth.productbyronee.me"));
  assert.ok(!/script-src[^;]*unsafe-inline/.test(csp), "scripts must not allow unsafe-inline");
  assert.ok(!/script-src[^;]*\*/.test(csp), "scripts must not allow wildcard");
  assert.ok(csp.includes("connect-src 'self' https://auth.productbyronee.me"));
});

test("health, robots, sitemap, manifest, security.txt are valid", () => {
  const health = JSON.parse(read("health.json"));
  assert.equal(health.status, "ok"); assert.equal(health.app, CONFIG.repo);
  assert.equal(health.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(healthStatus(CONFIG).status, "ok");
  assert.ok(read("robots.txt").includes("Sitemap:"));
  assert.ok(read("sitemap.xml").includes(CONFIG.live));
  const man = JSON.parse(read("site.webmanifest"));
  assert.ok(man.name && man.start_url && man.display);
  assert.ok(read(".well-known/security.txt").includes("Contact:"));
  assert.ok(read("404.html").includes('href="/"'));
});

test("index has accessibility and resilience hooks, no inline scripts", () => {
  const html = read("index.html");
  for (const s of ['lang="en"', "skip-link", 'aria-live="polite"', 'id="app-error"', 'id="offline-banner"',
                   "<noscript>", 'rel="manifest"', "https://auth.productbyronee.me/admin-check.js"])
    assert.ok(html.includes(s), "missing " + s);
  assert.ok(!/<script(?![^>]*src=)/.test(html), "inline script would break CSP");
  const css = read("src/styles.css");
  assert.ok(css.includes(":focus-visible") && css.includes("prefers-reduced-motion"));
});

test("sanitisation whitelists keys, clamps numbers, rejects bad selects", () => {
  const f = CONFIG.fields.find(x => x.t !== "select");
  const sel = CONFIG.fields.find(x => x.t === "select");
  const dirty = { [f.k]: 10 ** 9, evil: "<script>", __proto__: {} };
  if (sel) dirty[sel.k] = "not-an-option";
  const clean = sanitizeState(dirty, CONFIG);
  assert.equal(clean[f.k], f.mx);
  assert.ok(!("evil" in clean));
  if (sel) assert.equal(clean[sel.k], sel.d);
  assert.deepEqual(sanitizeState(null, CONFIG), CONFIG.defaults);
  assert.deepEqual(sanitizeState("junk", CONFIG), CONFIG.defaults);
});

test("storage schema migration and corruption recovery", () => {
  const v0 = migrateStored(JSON.stringify({ ...CONFIG.defaults }), CONFIG);
  assert.equal(v0.migrated, true); assert.deepEqual(v0.state, CONFIG.defaults);
  const v1 = migrateStored(serializeState(CONFIG.defaults), CONFIG);
  assert.equal(v1.migrated, false); assert.deepEqual(v1.state, CONFIG.defaults);
  assert.equal(migrateStored("{corrupt", CONFIG).recovered, true);
  assert.equal(migrateStored(JSON.stringify({ v: 999, state: {} }), CONFIG).recovered, true);
  assert.deepEqual(migrateStored(null, CONFIG).state, CONFIG.defaults);
});

test("escaping and export idempotency", () => {
  assert.equal(escapeHtml('<a href="x">&\''), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  const a = exportId(CONFIG.defaults, CONFIG);
  assert.equal(a, exportId({ ...CONFIG.defaults }, CONFIG));
  const f = CONFIG.fields.find(x => x.t !== "select");
  assert.notEqual(a, exportId({ ...CONFIG.defaults, [f.k]: f.mn }, CONFIG));
});

test("feature flags default on, override off, ignore unknown", () => {
  assert.deepEqual(parseFeatureFlags(""), { atlas: true, export: true, healthCheck: true });
  const flags = parseFeatureFlags("?ff=atlas:off,export:on,bogus:off");
  assert.equal(flags.atlas, false); assert.equal(flags.export, true);
  assert.ok(!("bogus" in flags));
});

test("fetch helper: origin allowlist, retry with backoff, no retry on 404", async () => {
  await assert.rejects(fetchWithResilience("https://evil.example/x", { fetchImpl: async () => ({ status: 200 }) }), /origin-not-allowed/);
  const delays = []; let calls = 0;
  const flaky = async () => { calls++; if (calls < 3) throw new Error("down"); return { status: 200 }; };
  const res = await fetchWithResilience("./health.json", { fetchImpl: flaky, sleep: async ms => delays.push(ms), random: () => 0 });
  assert.equal(res.status, 200); assert.equal(calls, 3);
  assert.deepEqual(delays, [200, 400], "exponential backoff");
  let calls404 = 0;
  const r404 = await fetchWithResilience("./health.json", { fetchImpl: async () => { calls404++; return { status: 404 }; }, sleep: async () => {} });
  assert.equal(r404.status, 404); assert.equal(calls404, 1);
});

test("fetch helper: timeout and circuit breaker", async () => {
  const hang = () => new Promise(() => {});
  await assert.rejects(
    fetchWithResilience("./health.json", { fetchImpl: hang, timeoutMs: 20, retries: 0, sleep: async () => {} }), /timeout/);
  let now = 0;
  const breaker = new CircuitBreaker({ threshold: 2, cooldownMs: 1000, now: () => now });
  const fail = async () => { throw new Error("down"); };
  for (let i = 0; i < 2; i++)
    await assert.rejects(fetchWithResilience("./health.json", { fetchImpl: fail, retries: 0, breaker, sleep: async () => {} }));
  assert.equal(breaker.state, "open");
  await assert.rejects(fetchWithResilience("./health.json", { fetchImpl: fail, retries: 0, breaker }), /circuit-open/);
  now = 2000; assert.equal(breaker.state, "half-open");
});

test("performance budget and no secrets or payments in shipped files", () => {
  let total = 0;
  for (const p of ["index.html", "src/app.js", "src/logic.js", "src/concepts.js", "src/engineering.js", "src/styles.css"])
    total += statSync(new URL("../" + p, import.meta.url)).size;
  assert.ok(total < 150000, "assets " + total + " bytes exceed 150KB budget");
  const shipped = ["index.html", "src/app.js", "src/logic.js", "src/engineering.js", "_headers", "health.json"].map(read).join("\n");
  assert.ok(!/(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|-----BEGIN|razorpay)/i.test(shipped));
  assert.ok(!/(api[_-]?key|secret|password)\s*[:=]\s*["'][^"']{8,}["']/i.test(shipped));
});
