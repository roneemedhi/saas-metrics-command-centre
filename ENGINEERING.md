# Engineering: SaaS Metrics Command Centre

Version 1.1.0, 22 December 2026. Live: https://saasmetrics.productbyronee.me/ Repository: https://github.com/roneemedhi/saas-metrics-command-centre

This is a static Cloudflare Pages dashboard: plain HTML, CSS and JavaScript,
zero runtime dependencies, no backend, no database, no accounts, no payments.
Every concept below is mapped honestly to what is implemented in this repo,
what the Cloudflare/GitHub platform provides, or why it does not apply.
Nothing here claims Kubernetes, queues, databases or servers that do not exist.

## Architecture and data flow

Browser loads `index.html`, `src/styles.css`, `src/app.js`, `src/logic.js`,
`src/concepts.js` and `src/engineering.js` from the Cloudflare edge.
All scoring runs locally. Inputs persist only in `localStorage` under a
versioned envelope. The only cross-origin resource is
`https://auth.productbyronee.me/admin-check.js`, which may reveal an admin
badge; the app works fully if it fails or is blocked. The app also fetches
same-origin `health.json` through a timeout/retry/circuit-breaker helper.
Exports are generated in the browser and downloaded by the user; nothing is
uploaded anywhere.

## Threat model

Assets: page integrity, the user's on-device inputs, deploy credentials
(held by GitHub/Cloudflare, never in this repo). Threats: script injection
via stored or typed input, a compromised or spoofed third-party script,
clickjacking, downgrade to HTTP, cache poisoning of stale assets, and
supply-chain compromise. Controls: strict CSP with a single allowlisted
script origin, output escaping everywhere, frame denial, HSTS, short asset
cache lifetimes with revalidating HTML, zero npm dependencies, CI on every
change, and no secrets to steal. Residual risk: if the auth origin itself
were compromised its script runs with page privileges; that trust is
explicit and limited to that one origin. localStorage is readable by any
script on the origin, so the app never collects sensitive data.

## Privacy

No cookies, no analytics or tracking scripts, no fingerprinting, no data
leaves the device. Reset clears saved state. Exports contain only what the
user typed and are created locally.

## Accessibility

Skip link, semantic landmarks, labelled controls, aria-live status and
error regions, visible focus, minimum 44px targets, reduced-motion
support, responsive layout, dark/light themes, English/Hindi/Spanish UI
strings. Automated static checks run in tests; a manual screen-reader and
keyboard pass remains part of release QA.

## Performance budget

Total first-load assets under 150 KB uncompressed (currently tens of KB),
no web fonts, no images beyond two small SVGs, zero third-party requests
except the admin-check script. Target: largest contentful paint under
2.5s and interaction response under 100ms on a mid-range phone over 4G;
p99 page load dominated by network, budgeted at 4s. A file-size test
fails CI if the budget is breached.

## SLO, SLI and error budget

SLIs: `health.json` availability, successful page render, asset weight
versus budget. SLO: 99.5% monthly availability of the static site and
health endpoint, sized honestly for a free tool on a managed platform.
Error budget: roughly 3.6 hours of downtime a month; burning more than
half pauses feature work until reliability fixes land. These are targets
measured via platform analytics and uptime checks, not guarantees.

## Observability, logging, monitoring, alerting

Client errors hit an error boundary with a recoverable message; offline
and empty states are explicit. Nothing is logged remotely and no user
input is transmitted. Monitoring plan: Cloudflare analytics plus an
external uptime check against `health.json`; alerting plan: uptime alert
to the owner and GitHub CI failure notifications. No paging rotation
exists; the owner is the responder, stated plainly.

## Incident, on-call and postmortem runbook

1. Confirm impact: load the live URL and `health.json` from a fresh network.
2. Roll back first: in Cloudflare Pages, promote the last known-good
   deployment. Do not debug forward on production.
3. If the fault is content, revert the commit on GitHub and let Pages redeploy.
4. Verify: health endpoint ok, dashboard renders, export works, no console errors.
5. Postmortem within a week: summary, timeline, impact, root cause,
   what detected it, action items with owners and dates. Blameless.

## Deployment: canary, blue-green, rollback, feature flags

Every commit gets a Pages preview deployment (the canary). Production
promotion is the blue-green switch between deployments; rollback is
re-promoting the previous deployment. There is no percentage traffic
split on this setup. In-app feature flags default in code and can be
overridden per visit with `?ff=atlas:off` style parameters for safe
testing without a deploy.

## Cache, CDN, edge and invalidation

Cloudflare edge-caches all files. `_headers` sets HTML to revalidate,
`/src/*` to one hour with stale-while-revalidate, icons to a week, and
`health.json` to no-store. Filenames are not content-hashed, so lifetimes
stay short on purpose; a new deployment replaces files at the edge.

## Platform network and transport notes

Rate limiting, WAF and DDoS mitigation are Cloudflare edge capabilities;
custom rules depend on zone plan and are not set by this repo. TLS is
terminated by Cloudflare with HSTS from `_headers`. DNS is Cloudflare
managed. HTTP/2 and HTTP/3 are served automatically where supported.
Load balancing and reverse proxying are the edge itself; there is no origin.

## Security controls

Secrets: none in repo, `.env*` git-ignored, placeholders only in
`.env.example`, secret-pattern scan in tests. IAM/OAuth: deploy access is
GitHub/Cloudflare account control; in-app admin recognition is the
external auth script, and this app holds no tokens, so JWT rotation is
not applicable here. CORS: no cross-origin data reads; CSP `connect-src`
and the fetch helper allowlist only self and the auth origin. CSRF, SQL
injection and SSRF have no surface (no sessions, database or server
fetches) and the client fetch allowlist closes the browser equivalent.
XSS: escaping plus CSP. CSP `script-src` allows self and the auth origin
only, never unsafe-inline; `style-src` keeps unsafe-inline solely for
inline style attributes. Frame ancestors denied, object-src none,
base-uri and form-action locked to self, Permissions-Policy disables
camera, microphone, geolocation, payment and USB.

## Resilience controls

Timeouts, bounded retries with exponential backoff and jitter, and a
circuit breaker wrap the health fetch. Export is idempotent and
deterministic with a content-hash export ID. Stored state is schema
versioned with migration from the v0 bare-object format, sanitised on
load, and corrupt data recovers to defaults. Input validation clamps
numbers and whitelists select values before anything renders.

## Health check, versioning, dependencies, CI/CD, tests

`health.json` reports status, app, version and schema version for uptime
checks. Semantic versioning in `package.json` and `CHANGELOG.md`.
Zero npm dependencies; GitHub Actions pinned by major version with
weekly Dependabot. CI runs `npm test` (Node's built-in runner) on push
and pull request: logic, atlas coverage, and engineering controls
(headers, CSP, health, sanitisation, migration, export idempotency,
fetch resilience, flags, accessibility statics, performance budget,
secret scan).

## Concept map

| Concept | Status | Honest note |
| --- | --- | --- |
| Rate limiting | Provided by Cloudflare/GitHub platform | No server or API to throttle. Cloudflare edge rate limiting is available on the zone if abuse appears; client-side, input handling is local and cheap. |
| Caching | Implemented in app | _headers cache rules plus browser cache; HTML revalidates, assets cache briefly with stale-while-revalidate because filenames are not content-hashed. |
| Load balancing | Provided by Cloudflare/GitHub platform | Cloudflare anycast edge serves static files from many locations; there are no origin servers to balance. |
| Reverse proxies | Provided by Cloudflare/GitHub platform | Cloudflare edge acts as the front door in front of Pages storage; no self-run proxy. |
| API gateways | Not applicable | There is no API. The only cross-origin call is the admin-check script from auth.productbyronee.me, allowlisted in CSP. |
| CI/CD | Implemented in app | GitHub Actions runs the full test suite on push and pull request; Cloudflare Pages deploys from git. No deploy happens from this repo's code alone. |
| Docker | Not applicable | Nothing to containerise: plain HTML/CSS/JS with zero runtime dependencies, served as static files. |
| Kubernetes | Not applicable | No containers, services or scaling units exist. Claiming it would be false; Pages replaces the whole layer. |
| Service discovery | Not applicable | One static site, no services to discover. The single external dependency is a fixed, allowlisted URL. |
| Circuit breakers | Implemented in app | CircuitBreaker in src/engineering.js wraps the health fetch; opens after 3 failures for 30s, half-opens after cooldown. Unit-tested. |
| Timeouts | Implemented in app | fetchWithResilience aborts at 3s by default via AbortController plus a race guard. Unit-tested. |
| Retries | Implemented in app | Bounded retries (default 2) only on network errors, timeouts, 429 and 5xx; never on other 4xx. Unit-tested. |
| Exponential backoff | Implemented in app | Delay doubles per attempt with jitter, injectable sleep/random for tests. Unit-tested. |
| Idempotency | Implemented in app | Exports are deterministic: same inputs produce the same export ID and file content; double-clicks are guarded. State writes are overwrite-only. |
| Message queues | Not applicable | No asynchronous work, producers or consumers. All computation is synchronous in the browser. |
| Pub/sub | Not applicable | No events leave the page; in-page DOM events are the only pub/sub, which needs no broker. |
| Event-driven architecture | Not applicable | The UI reacts to input events locally; there is no distributed event system to design. |
| Distributed transactions | Not applicable | No database, no multi-service writes, nothing to make atomic across systems. |
| Saga pattern | Not applicable | No multi-step distributed workflow exists; the longest flow is render, then save to localStorage. |
| Dead letter queues | Not applicable | No queue, so no poison messages. Failed fetches surface as an offline/error state instead. |
| Cron jobs | Provided by Cloudflare/GitHub platform | No scheduled app work. Dependabot checks weekly on GitHub; any future scheduled check would be a GitHub Actions schedule, not app code. |
| WebSockets | Not applicable | No real-time data. Adding a socket would add cost and attack surface for zero user benefit. |
| Long polling | Not applicable | Nothing changes server-side between visits, so there is nothing to poll. |
| Server-sent events | Not applicable | No server stream exists; content is fixed at deploy time. |
| CDN | Provided by Cloudflare/GitHub platform | Cloudflare Pages serves every file from its edge CDN by default. |
| Edge caching | Provided by Cloudflare/GitHub platform | Pages assets are edge-cached; _headers tunes browser and shared cache lifetimes per path. |
| Cache invalidation | Implemented in app | Short asset lifetimes plus revalidating HTML bound staleness; a new Pages deployment replaces files and Cloudflare purges on deploy. |
| Feature flags | Implemented in app | parseFeatureFlags with in-code defaults and a ?ff=name:off URL override for atlas, export and health check. Nothing persisted or sent. Unit-tested. |
| Blue-green deployment | Provided by Cloudflare/GitHub platform | Pages keeps previous deployments; promoting or reverting a deployment is the blue-green switch. Procedure in the runbook below. |
| Canary releases | Provided by Cloudflare/GitHub platform | Pages preview deployments give a canary URL per branch/commit before production promotion; there is no percentage traffic split on the free static setup, stated honestly. |
| Rolling deployments | Provided by Cloudflare/GitHub platform | Edge propagation replaces files progressively across locations; no instances to roll. |
| Rollbacks | Provided by Cloudflare/GitHub platform | One-click rollback to a previous Pages deployment, plus git revert. Runbook below; rollback is preferred over hotfixing under pressure. |
| Health checks | Implemented in app | health.json is a static liveness document for uptime checks, and the app fetches it through the resilient helper to set its health state. It proves the deploy serves, not deep correctness. |
| Liveness/readiness probes | Not applicable | No container to probe. health.json plus a successful page render is the honest static equivalent. |
| Monitoring | Provided by Cloudflare/GitHub platform | Plan: Cloudflare analytics and an external uptime check on health.json. No third-party tracker is embedded, by privacy choice. |
| Logging | Implemented in app | Client errors are caught and shown as a recoverable message; nothing is logged remotely and no user input is ever sent. Platform request logs live in Cloudflare. |
| Distributed tracing | Not applicable | One page, one optional same-origin fetch; there is no trace to distribute. The export ID is the correlation handle for support. |
| Metrics | Implemented in app | Defined below (SLIs, performance budget). Collection is platform analytics plus local checks, not custom telemetry. |
| Alerts | Provided by Cloudflare/GitHub platform | Plan: uptime alert on health.json and CI failure notifications on GitHub. No paging tool is wired up yet, stated honestly. |
| SLOs | Implemented in app | Targets defined below, sized for a free static tool rather than borrowed enterprise numbers. |
| SLIs | Implemented in app | Availability of health.json, page render success, and asset weight versus budget. |
| Error budgets | Implemented in app | Defined below; burning it pauses feature work in favour of fixes. |
| Observability | Implemented in app | Health endpoint, error boundary, offline state, CI status and platform analytics. Deliberately no session replay or fingerprinting. |
| Secrets management | Implemented in app | There are no secrets: no keys in code, .env files git-ignored, .env.example holds placeholders only, secret scan in tests and release checks. |
| IAM | Provided by Cloudflare/GitHub platform | GitHub and Cloudflare account permissions govern who can deploy; the app itself has no accounts or roles beyond the external admin badge. |
| OAuth | Provided by Cloudflare/GitHub platform | No login in this app. Admin recognition comes from auth.productbyronee.me/admin-check.js, owned outside this repo. |
| JWT rotation | Not applicable | This app issues, stores and reads no tokens. If the external auth service uses JWTs, rotation is its responsibility and is not claimed here. |
| TLS | Provided by Cloudflare/GitHub platform | Cloudflare terminates HTTPS; HSTS in _headers forces secure transport, upgrade-insecure-requests in CSP. |
| Encryption at rest | Not applicable | No server-side storage. On-device state in localStorage is plaintext by platform design, so the app never asks for sensitive data. |
| Encryption in transit | Provided by Cloudflare/GitHub platform | HTTPS everywhere via Cloudflare; no plain-HTTP subresources, enforced by CSP. |
| WAF | Provided by Cloudflare/GitHub platform | Cloudflare network protections apply; custom WAF rules depend on zone plan and are not configured by this repo, stated honestly. |
| DDoS protection | Provided by Cloudflare/GitHub platform | Cloudflare edge absorbs volumetric attacks for static assets; there is no origin to overwhelm. |
| CORS | Implemented in app | No cross-origin data reads. CSP connect-src allowlists only self and auth.productbyronee.me; the fetch helper also enforces an origin allowlist. |
| CSRF | Not applicable | No cookies, sessions or state-changing requests exist to forge. Forms never submit anywhere. |
| SQL injection | Not applicable | No SQL, no database, no query construction anywhere in the codebase. |
| SSRF | Not applicable | No server fetches URLs. Client-side, the fetch helper rejects non-allowlisted origins, closing the browser-side equivalent. |
| Latency | Implemented in app | Static edge delivery plus a performance budget below; computation is local and effectively instant. |
| Throughput | Provided by Cloudflare/GitHub platform | Edge CDN throughput scales without app involvement; the page itself is tens of kilobytes. |
| p99/tail latency | Implemented in app | Budgeted below as a target for page load; tail risk is dominated by the user's network, not app code. |
| Cold starts | Not applicable | No functions or containers to cold-start; static files serve immediately. |
| Serverless limits | Not applicable | No serverless functions are used, so no execution, memory or concurrency limits apply. |
| Network partitions | Implemented in app | Offline and online states are handled in the UI; the dashboard keeps working from loaded assets and local state. |
| Clock skew | Not applicable | No logic depends on wall-clock agreement; export IDs are content hashes, not timestamps. |
| DNS | Provided by Cloudflare/GitHub platform | Cloudflare DNS for the subdomain; no app-level DNS behaviour. |
| TCP vs UDP | Provided by Cloudflare/GitHub platform | Transport is the platform's choice (TCP for HTTPS, UDP under HTTP/3/QUIC); the app is transport-agnostic. |
| HTTP/2 and HTTP/3 | Provided by Cloudflare/GitHub platform | Cloudflare serves modern HTTP versions automatically where the client supports them. |
| gRPC | Not applicable | No service-to-service calls exist; a binary RPC layer would be pure overhead. |
| Webhooks | Not applicable | Nothing external needs to notify this app, and it exposes no endpoint to receive calls. |
| API versioning | Implemented in app | No public API; the versioned contract that exists is the localStorage schema (v1 envelope with migration) and health.json's version field. |
| Semantic versioning | Implemented in app | package.json version, CHANGELOG entries per release, health.json reports the running version. |
| Infrastructure as code | Implemented in app | Config as code in-repo: _headers, CI workflow, Dependabot. No cloud resources are provisioned by code because Pages needs none here. |
| Terraform | Not applicable | No infrastructure to declare; introducing Terraform for one static site would be ceremony without benefit. |
| Helm charts | Not applicable | No Kubernetes, therefore no charts. Listed so the absence is explicit, not overlooked. |
| Build caching | Provided by Cloudflare/GitHub platform | There is no build step; GitHub Actions caches nothing because tests run on raw source with zero installs. |
| Dependency hell | Implemented in app | Zero runtime and zero dev dependencies in package.json; only GitHub Actions versions to keep current via Dependabot. |
| Production incidents | Implemented in app | Runbook below: detect via health check, roll back first, fix second, write it up. |
| On-call | Implemented in app | Single-owner reality stated plainly: the owner is the responder; the runbook is written so any helper can execute rollback without context. |
| Postmortems | Implemented in app | Template in the runbook; blameless, timeline, impact, root cause, actions with owners. |
| Database indexing | Not applicable | No database. The 710-term atlas is an in-memory array searched linearly, which is fast at this size and tested. |
| CAP theorem | Not applicable | No replicated data store, so no consistency/availability trade-off to make. Local state is single-device by design. |
| Distributed locks | Not applicable | Single browser tab writes local state; no shared resource needs locking. |
| XSS | Implemented in app | All rendered values pass through escapeHtml, CSP blocks inline scripts and foreign script origins, no eval or innerHTML with unescaped data. Unit-tested. |
| CSP | Implemented in app | Strict policy in _headers: script-src self plus the one auth origin, no unsafe-inline for scripts. style-src keeps unsafe-inline only because the app uses inline style attributes for bar widths and layout tweaks. |
| Accessibility | Implemented in app | Skip link, landmarks, labels, aria-live status, focus-visible outlines, 44px targets, reduced-motion support, dark/light themes. Static checks in tests; manual screen-reader pass still recommended. |
| Privacy | Implemented in app | No analytics scripts, no cookies, no data leaves the device; inputs persist only in localStorage and exports are user-initiated downloads. |
| Performance budgets | Implemented in app | Budget below, enforced by a file-size test so regressions fail CI. |
| Dependency management | Implemented in app | Zero npm dependencies, pinned-major GitHub Actions, weekly Dependabot for actions, licence noted in README. |
