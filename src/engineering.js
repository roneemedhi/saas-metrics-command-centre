// Engineering controls for a static, backend-free dashboard.
// Pure and dependency-free so every helper is unit-tested in Node.
export const SCHEMA_VERSION = 1;
export const APP_VERSION = "1.1.0";
export const ALLOWED_FETCH_ORIGINS = ["https://auth.productbyronee.me", "https://productbyronee.me"];
export const DEFAULT_FLAGS = { atlas: true, export: true, healthCheck: true };

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function validateField(field, value) {
  if (field.t === "select") return field.o.includes(value) ? value : field.d;
  const n = Number(value);
  if (!Number.isFinite(n)) return field.d;
  return Math.min(field.mx, Math.max(field.mn, n));
}

// Whitelist known keys only, clamp numbers, reject unknown select values.
// Anything unexpected in storage or input can never reach rendering.
export function sanitizeState(input, config) {
  const out = { ...config.defaults };
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  for (const f of config.fields) if (f.k in input) out[f.k] = validateField(f, input[f.k]);
  return out;
}

// v0 stored a bare state object; v1 wraps it in {v, state}. Corrupt or
// future-version data falls back to defaults instead of breaking the app.
export function migrateStored(raw, config) {
  if (!raw) return { state: { ...config.defaults }, migrated: false, recovered: false };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && "v" in parsed) {
      if (parsed.v === SCHEMA_VERSION) return { state: sanitizeState(parsed.state, config), migrated: false, recovered: false };
      return { state: { ...config.defaults }, migrated: false, recovered: true };
    }
    return { state: sanitizeState(parsed, config), migrated: true, recovered: false };
  } catch { return { state: { ...config.defaults }, migrated: false, recovered: true }; }
}
export function serializeState(state) { return JSON.stringify({ v: SCHEMA_VERSION, state }); }

export function safeStore(storage, key, value) {
  try { storage.setItem(key, value); return true; } catch { return false; } // quota / private mode
}

// Deterministic export identity: same inputs, same ID and same file content,
// so re-exporting is idempotent and duplicates are recognisable.
export function exportId(state, config) {
  const stable = config.fields.map(f => f.k + "=" + String(state[f.k])).join("|");
  let h = 0x811c9dc5;
  for (let i = 0; i < stable.length; i++) { h ^= stable.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return "exp-" + h.toString(16).padStart(8, "0");
}

// Feature flags: defaults in code, overridable per-visit via ?ff=atlas:off,export:on
// Unknown flags are ignored; nothing is persisted or sent anywhere.
export function parseFeatureFlags(search, defaults = DEFAULT_FLAGS) {
  const flags = { ...defaults };
  try {
    const raw = new URLSearchParams(search || "").get("ff");
    if (raw) for (const part of raw.split(",")) {
      const [k, v] = part.split(":");
      if (k in flags) flags[k] = v !== "off" && v !== "0" && v !== "false";
    }
  } catch { /* keep defaults */ }
  return flags;
}

export class CircuitBreaker {
  constructor({ threshold = 3, cooldownMs = 30000, now = () => Date.now() } = {}) {
    this.threshold = threshold; this.cooldownMs = cooldownMs; this.now = now;
    this.failures = 0; this.openedAt = 0;
  }
  get state() {
    if (this.failures < this.threshold) return "closed";
    return this.now() - this.openedAt >= this.cooldownMs ? "half-open" : "open";
  }
  recordSuccess() { this.failures = 0; this.openedAt = 0; }
  recordFailure() { this.failures++; if (this.failures >= this.threshold) this.openedAt = this.now(); }
}

const defaultSleep = ms => new Promise(r => setTimeout(r, ms));

// Client fetch guardrails: origin allowlist (no arbitrary URLs), timeout,
// bounded retries with exponential backoff + jitter on network errors,
// timeouts, 429 and 5xx only, and an optional circuit breaker.
export async function fetchWithResilience(url, opts = {}) {
  const { timeoutMs = 3000, retries = 2, baseDelayMs = 200, fetchImpl = globalThis.fetch,
          sleep = defaultSleep, random = Math.random, breaker = null,
          allowedOrigins = ALLOWED_FETCH_ORIGINS } = opts;
  if (/^https?:\/\//i.test(url)) {
    let origin; try { origin = new URL(url).origin; } catch { throw new Error("invalid-url"); }
    if (!allowedOrigins.includes(origin)) throw new Error("origin-not-allowed");
  }
  if (breaker && breaker.state === "open") throw new Error("circuit-open");
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(baseDelayMs * 2 ** (attempt - 1) + random() * baseDelayMs);
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    let timer;
    try {
      const timeout = new Promise((_, reject) => { timer = setTimeout(() => { ctrl?.abort(); reject(new Error("timeout")); }, timeoutMs); });
      const res = await Promise.race([fetchImpl(url, { signal: ctrl?.signal, cache: "no-store" }), timeout]);
      clearTimeout(timer);
      if (res && (res.status === 429 || res.status >= 500) && attempt < retries) { lastError = new Error("http-" + res.status); continue; }
      breaker?.recordSuccess();
      return res;
    } catch (e) {
      clearTimeout(timer);
      lastError = e;
      if (attempt >= retries) break;
    }
  }
  breaker?.recordFailure();
  throw lastError || new Error("fetch-failed");
}

export function healthStatus(config) {
  return { status: "ok", app: config.repo, version: APP_VERSION, schemaVersion: SCHEMA_VERSION };
}
