// Archetype stage: a distinct interactive visualisation per app (v1.2.0 redesign).
// Driven live by the dashboard result; controls either explore the stage or
// drive the real dashboard fields, so nothing here is decorative-only.
import { CONFIG } from "./logic.js";
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let sel = 0, aux = 50, flipped = false, streak = 0, timer = null, secs = 30;
let lastR = null;

function driveField(idx, value) {
  const ranges = [...document.querySelectorAll('#fields input[type="range"]')];
  const el = ranges[idx] || ranges[0];
  if (!el) return;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function detail(r) {
  const row = r.rows[clamp(sel, 0, r.rows.length - 1)] || [];
  return `<div class="stage-detail" role="status"><b>${esc(row[0] || "")}</b><span>${esc(row[1] || "")}</span><span>${esc(row[2] || "")}</span><em>${esc(row[3] || "")}</em></div>`;
}
function pick(r, cls) {
  return r.rows.map((row, i) =>
    `<button type="button" class="${cls}${i === sel ? " on" : ""}" data-pick="${i}" aria-pressed="${i === sel}">${esc(row[0])}</button>`).join("");
}
function bindPick(root) {
  root.querySelectorAll("[data-pick]").forEach(b => b.addEventListener("click", () => { sel = Number(b.dataset.pick); render(lastR); }));
}
function auxSlider(label, fn) {
  return `<label class="stage-aux">${esc(label)} <b>${aux}</b><input type="range" min="0" max="100" step="5" value="${aux}" data-aux aria-label="${esc(label)}"></label>`;
}
function bindAux(root, fn) {
  const el = root.querySelector("[data-aux]");
  if (el) el.addEventListener("input", () => { aux = Number(el.value); fn(aux); });
}

const R = {
  // 1 Node-graph constellation builder: draggable nodes, click to inspect.
  "agent-stack-planner"(r) {
    const nodes = r.rows.map((row, i) => {
      const a = (i / Math.max(1, r.rows.length)) * Math.PI * 2 - Math.PI / 2;
      const rad = 30 + (100 - (r.series[i] ? r.series[i][1] : 50)) * 0.18;
      return { x: 50 + Math.cos(a) * rad, y: 50 + Math.sin(a) * rad * 0.78, row };
    });
    const lines = nodes.map(n => `<line x1="50" y1="50" x2="${n.x}" y2="${n.y}"/>`).join("");
    return {
      html: `<svg class="stage-svg" viewBox="0 0 100 100" role="img" aria-label="Stack constellation graph">${lines}
        <circle class="hub" cx="50" cy="50" r="7"/><text x="50" y="52" class="svg-t">${r.score}</text>
        ${nodes.map((n, i) => `<g class="node${i === sel ? " on" : ""}" data-pick="${i}" tabindex="0" role="button" aria-label="${esc(n.row[0])}"><circle cx="${n.x}" cy="${n.y}" r="${i === sel ? 6 : 4.5}"/><text x="${n.x}" y="${n.y - 7}" class="svg-s">${esc(String(n.row[0]).split(" ")[0])}</text></g>`).join("")}</svg>
        <div class="stage-row">${pick(r, "stage-chip")}</div>${auxSlider("Autonomy dial drives dashboard", null)}${detail(r)}`,
      bind(root) { bindPick(root); bindAux(root, v => driveField(0, v)); }
    };
  },
  // 2 Studio critique canvas: before/after slider + annotation pins.
  "design-taste-audit"(r) {
    return {
      html: `<div class="ba" style="--split:${aux}%">
          <div class="ba-before"><span class="ba-tag">Before</span>${r.rows.map((row, i) => `<button type="button" class="pin${i === sel ? " on" : ""}" data-pick="${i}" style="left:${14 + i * 22}%;top:${24 + (i % 3) * 22}%" aria-label="Annotation ${esc(row[0])}">${i + 1}</button>`).join("")}<div class="ba-wire"></div></div>
          <div class="ba-after"><span class="ba-tag">After</span><b>${r.score}/100</b><span>${esc(r.verdict)}</span></div>
        </div>${auxSlider("Reveal the redesign", null)}${detail(r)}`,
      bind(root) { bindPick(root); bindAux(root, () => render(lastR)); }
    };
  },
  // 3 Filmstrip storyboard: scrubber selects shot cards.
  "cinematic-brand-board"(r) {
    const shot = clamp(Math.round(aux / 100 * (r.rows.length - 1)), 0, r.rows.length - 1);
    return {
      html: `<div class="filmstrip">${r.rows.map((row, i) => `<button type="button" class="shot${i === shot ? " on" : ""}" data-shot="${i}" aria-pressed="${i === shot}"><span class="shot-no">SC ${i + 1}</span><b>${esc(row[0])}</b><small>${esc(row[1])}</small></button>`).join("")}</div>
        ${auxSlider("Scrub the storyboard timeline", null)}
        <div class="stage-detail" role="status"><b>Now shooting: ${esc(r.rows[shot][0])}</b><span>${esc(r.rows[shot][2])}</span><em>${esc(r.rows[shot][3])}</em></div>`,
      bind(root) {
        root.querySelectorAll("[data-shot]").forEach(b => b.addEventListener("click", () => { sel = Number(b.dataset.shot); aux = r.rows.length > 1 ? Math.round(sel / (r.rows.length - 1) * 100) : 0; render(lastR); }));
        bindAux(root, () => render(lastR));
      }
    };
  },
  // 4 Mission-control radar: SVG radar + readiness gates.
  "production-ai-readiness-os"(r) {
    const pts = r.series.map((s, i) => {
      const a = (i / r.series.length) * Math.PI * 2 - Math.PI / 2, rad = clamp(s[1], 0, 100) * 0.42;
      return `${50 + Math.cos(a) * rad},${50 + Math.sin(a) * rad}`;
    }).join(" ");
    return {
      html: `<div class="mission"><svg class="stage-svg" viewBox="0 0 100 100" role="img" aria-label="Readiness radar">
        ${[14, 28, 42].map(rad => `<circle class="ring" cx="50" cy="50" r="${rad}"/>`).join("")}
        <polygon class="radar-fill" points="${pts}"/><text x="50" y="53" class="svg-t">${r.score}</text></svg>
        <div class="gates">${r.rows.map((row, i) => `<button type="button" class="gate${i === sel ? " on" : ""}" data-pick="${i}" aria-pressed="${i === sel}"><span class="gate-dot ${clamp(r.series[i] ? r.series[i][1] : 0, 0, 100) >= 60 ? "go" : "hold"}"></span>${esc(row[0])}<b>${Math.round(clamp(r.series[i] ? r.series[i][1] : 0, 0, 100))}</b></button>`).join("")}</div></div>${detail(r)}`,
      bind: bindPick
    };
  },
  // 5 LLM lab bench: token stream + temperature control drives a field.
  "llm-foundations-lab"(r) {
    const words = r.rows.map(x => String(x[0])).join(" · ").split(" ");
    const shown = Math.max(3, Math.round(aux / 100 * words.length));
    return {
      html: `<div class="bench"><div class="token-stream" aria-label="Token stream">${words.slice(0, shown).map((w, i) => `<span class="token" style="animation-delay:${reduced() ? 0 : i * 60}ms">${esc(w)}</span>`).join("")}<span class="cursor" aria-hidden="true">▌</span></div>
        <div class="stage-row">${pick(r, "stage-chip")}</div>${auxSlider("Context window / stream length", null)}${detail(r)}</div>`,
      bind(root) { bindPick(root); bindAux(root, () => render(lastR)); }
    };
  },
  // 6 Flashcard arena: flip card, timed duel, streak.
  "ai-interview-concept-trainer"(r) {
    const row = r.rows[clamp(sel, 0, r.rows.length - 1)];
    return {
      html: `<div class="arena"><div class="arena-hud"><span>⏱ <b id="arena-secs">${secs}s</b></span><span>Streak <b>${streak}</b></span><span>Score <b>${r.score}</b></span></div>
        <button type="button" class="flashcard${flipped ? " flipped" : ""}" data-flip aria-pressed="${flipped}">
          <span class="fc-front"><small>Concept ${sel + 1} of ${r.rows.length}, tap to reveal</small><b>${esc(row[0])}</b></span>
          <span class="fc-back"><b>${esc(row[1])}</b><small>${esc(row[2])} · ${esc(row[3])}</small></span></button>
        <div class="stage-row">
          <button type="button" class="stage-chip" data-duel="know">I knew it</button>
          <button type="button" class="stage-chip" data-duel="miss">Missed it</button>
          <button type="button" class="stage-chip" data-duel="timer">${timer ? "Stop timer" : "Start 30s duel"}</button>
        </div></div>`,
      bind(root) {
        root.querySelector("[data-flip]").addEventListener("click", () => { flipped = !flipped; render(lastR); });
        root.querySelectorAll("[data-duel]").forEach(b => b.addEventListener("click", () => {
          if (b.dataset.duel === "know") { streak++; sel = (sel + 1) % r.rows.length; flipped = false; }
          if (b.dataset.duel === "miss") { streak = 0; flipped = true; }
          if (b.dataset.duel === "timer") {
            if (timer) { clearInterval(timer); timer = null; }
            else { secs = 30; timer = setInterval(() => { secs--; const el = $("#arena-secs"); if (el) el.textContent = secs + "s"; if (secs <= 0) { clearInterval(timer); timer = null; render(lastR); } }, 1000); }
          }
          render(lastR);
        }));
      }
    };
  },
  // 7 Fluency heatmap: team matrix cells.
  "ai-fluency-scorecard"(r) {
    const cols = r.series.length;
    const cells = [];
    r.rows.forEach((row, i) => r.series.forEach((s, j) => {
      const v = clamp(Math.round((s[1] + (i * 13 + j * 7) % 31 - 15)), 0, 100);
      cells.push(`<button type="button" class="heat${i === sel ? " on" : ""}" data-pick="${i}" style="--v:${v}" aria-label="${esc(row[0])} ${esc(s[0])} ${v}">${v}</button>`);
    }));
    return {
      html: `<div class="heatmap" style="--cols:${cols}">${cells.join("")}</div>
        <div class="stage-row">${r.series.map(s => `<span class="stage-tag">${esc(s[0])}</span>`).join("")}</div>${detail(r)}`,
      bind: bindPick
    };
  },
  // 8 Mountain journey: level camps along a path.
  "company-ai-maturity-roadmap"(r) {
    const camps = r.rows.map((row, i) => {
      const x = 8 + i * (84 / Math.max(1, r.rows.length - 1 || 1)), y = 82 - i * (62 / Math.max(1, r.rows.length - 1 || 1));
      return { x, y, row };
    });
    return {
      html: `<svg class="stage-svg mountain" viewBox="0 0 100 100" role="img" aria-label="Maturity mountain roadmap">
        <path class="ridge" d="M0,92 L26,58 L44,72 L66,34 L84,48 L100,16 L100,100 L0,100 Z"/>
        <polyline class="trail" points="${camps.map(c => `${c.x},${c.y}`).join(" ")}"/>
        ${camps.map((c, i) => `<g class="camp${i === sel ? " on" : ""}" data-pick="${i}" tabindex="0" role="button" aria-label="Camp ${i + 1} ${esc(c.row[0])}"><circle cx="${c.x}" cy="${c.y}" r="${i === sel ? 4.4 : 3.2}"/><text x="${c.x}" y="${c.y - 6}" class="svg-s">L${i + 1}</text></g>`).join("")}
        <text x="88" y="12" class="svg-t">⛳</text></svg>
        <div class="stage-row">${pick(r, "stage-chip")}</div>${detail(r)}`,
      bind: bindPick
    };
  },
  // 9 Marketplace shelves + shortlist tray.
  "ai-tool-picker"(r) {
    return {
      html: `<div class="shelves">${r.rows.map((row, i) => `<button type="button" class="shelf-card${i === sel ? " on" : ""}" data-pick="${i}" aria-pressed="${i === sel}"><span class="shelf-badge">${Math.round(clamp(r.series[i] ? r.series[i][1] : 0, 0, 100))}</span><b>${esc(row[0])}</b><small>${esc(row[1])}</small><span class="shelf-add">${i === sel ? "In tray ✓" : "Add to tray"}</span></button>`).join("")}</div>
        <div class="tray" role="status">Shortlist tray: <b>${esc(r.rows[sel][0])}</b> · ${esc(r.verdict)} · score ${r.score}/100</div>${detail(r)}`,
      bind: bindPick
    };
  },
  // 10 Blueprint schematic: swimlanes + approval gates.
  "agent-architecture-planner"(r) {
    const lanes = ["Sense", "Decide", "Act", "Verify"];
    return {
      html: `<div class="blueprint">${lanes.map((lane, li) => `<div class="lane"><span class="lane-name">${lane}</span>${r.rows.filter((_, i) => i % lanes.length === li).map(row => {
        const i = r.rows.indexOf(row);
        return `<button type="button" class="bp-node${i === sel ? " on" : ""}" data-pick="${i}" aria-pressed="${i === sel}">${esc(row[0])}<small>${esc(row[1])}</small></button>`;
      }).join("") || `<span class="bp-empty">—</span>`}</div>`).join("")}
        <div class="bp-gate" role="status">Approval gate: <b>${r.score >= 60 ? "human approves external actions" : "full human control"}</b> · ${esc(r.verdict)}</div></div>${detail(r)}`,
      bind: bindPick
    };
  },
  // 11 Trading terminal: ticker, sparklines, scenario slider drives field.
  "saas-metrics-command-centre"(r) {
    const spark = (base, seed) => {
      const pts = Array.from({ length: 12 }, (_, i) => `${i * 9},${26 - clamp(base + Math.sin(i * 1.3 + seed) * 14, 0, 100) * 0.24}`).join(" ");
      return `<svg class="spark" viewBox="0 0 100 30" aria-hidden="true"><polyline points="${pts}"/></svg>`;
    };
    return {
      html: `<div class="terminal"><div class="ticker" aria-hidden="true"><span>${r.kpis.map(k => `${esc(k[0])} ${esc(k[1])}`).join(" &nbsp;▲&nbsp; ")} &nbsp;▲&nbsp; SCORE ${r.score}</span></div>
        <div class="term-grid">${r.series.map((s, i) => `<button type="button" class="term-cell${i === sel % r.series.length ? " on" : ""}" data-term="${i}" aria-pressed="${i === sel % r.series.length}"><span>${esc(s[0])}</span><b>${Math.round(clamp(s[1], 0, 100))}</b>${spark(s[1], i * 2)}</button>`).join("")}</div>
        ${auxSlider("Scenario dial drives dashboard", null)}${detail(r)}</div>`,
      bind(root) {
        root.querySelectorAll("[data-term]").forEach(b => b.addEventListener("click", () => { sel = Number(b.dataset.term) % r.rows.length; render(lastR); }));
        bindAux(root, v => driveField(0, v));
      }
    };
  },
  // 12 Security vault: permission matrix with locks.
  "mcp-registry-risk-board"(r) {
    const perms = ["Read", "Write", "Exec", "Net"];
    return {
      html: `<div class="vault"><div class="vault-head"><span>🔐 Vault score <b>${r.score}</b></span><span>${esc(r.verdict)}</span></div>
        <div class="perm-grid" style="--cols:${perms.length + 1}"><span class="perm-h">Server</span>${perms.map(p => `<span class="perm-h">${p}</span>`).join("")}
        ${r.rows.map((row, i) => `<button type="button" class="perm-name${i === sel ? " on" : ""}" data-pick="${i}" aria-pressed="${i === sel}">${esc(row[0])}</button>${perms.map((p, j) => {
          const risk = clamp((r.series[i] ? r.series[i][1] : 50) - j * 18, 0, 100);
          return `<span class="perm ${risk >= 60 ? "deny" : risk >= 35 ? "review" : "allow"}" title="${esc(row[0])} ${p}">${risk >= 60 ? "🔒" : risk >= 35 ? "👁" : "✓"}</span>`;
        }).join("")}`).join("")}</div></div>${detail(r)}`,
      bind: bindPick
    };
  },
  // 13 Launch runway: gate checklist + go/no-go.
  "eval-guardrail-launch-gate"(r) {
    const go = r.score >= 65;
    return {
      html: `<div class="runway"><div class="runway-strip" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<span style="opacity:${0.25 + i * 0.09}"></span>`).join("")}<b class="plane" style="left:${clamp(r.score, 4, 92)}%">✈</b></div>
        <div class="gates-list">${r.rows.map((row, i) => {
          const v = clamp(r.series[i] ? r.series[i][1] : 0, 0, 100);
          return `<button type="button" class="gate-row${i === sel ? " on" : ""}" data-pick="${i}" aria-pressed="${i === sel}"><span class="gate-check ${v >= 60 ? "pass" : "fail"}">${v >= 60 ? "✓" : "!"}</span>${esc(row[0])}<b>${Math.round(v)}/100</b></button>`;
        }).join("")}</div>
        <div class="gono ${go ? "go" : "nogo"}" role="status">${go ? "GO for launch" : "NO-GO, hold the gate"} · ${esc(r.verdict)}</div></div>${detail(r)}`,
      bind: bindPick
    };
  },
  // 14 FinOps simulator: cost waterfall columns + savings gauge, slider drives field.
  "inference-cost-optimiser"(r) {
    let run = 100;
    const cols = r.series.map((s, i) => {
      const drop = Math.max(6, clamp(s[1], 0, 100) * 0.2);
      const top = run; run = Math.max(8, run - drop);
      return `<button type="button" class="wf-col${i === sel % r.series.length ? " on" : ""}" data-wf="${i}" aria-pressed="${i === sel % r.series.length}" aria-label="${esc(s[0])} saves ${Math.round(drop)} percent">
        <span class="wf-track"><i style="bottom:${run}%;height:${drop}%"></i><em style="bottom:${top}%"></em></span>
        <b>-${Math.round(drop)}%</b><small>${esc(s[0])}</small></button>`;
    }).join("");
    return {
      html: `<div class="finops"><div class="wf-cols">${cols}
        <div class="wf-final"><span class="wf-track"><i class="final" style="bottom:0;height:${run}%"></i></span><b>${Math.round(run)}%</b><small>Optimised cost</small></div></div>
        <div class="gauge" role="img" aria-label="Savings gauge ${r.score} of 100"><i style="width:${r.score}%"></i><b>${r.score}% optimised</b></div>
        ${auxSlider("Traffic dial drives dashboard", null)}${detail(r)}</div>`,
      bind(root) {
        root.querySelectorAll("[data-wf]").forEach(b => b.addEventListener("click", () => { sel = Number(b.dataset.wf) % r.rows.length; render(lastR); }));
        bindAux(root, v => driveField(0, v));
      }
    };
  }
};

function render(r) {
  if (!r) return;
  lastR = r;
  const host = $("#stage-body");
  const fn = R[CONFIG.repo];
  if (!host || !fn) return;
  sel = clamp(sel, 0, Math.max(0, r.rows.length - 1));
  const out = fn(r);
  host.innerHTML = out.html;
  if (out.bind) out.bind(host);
  host.querySelectorAll("[data-pick]").forEach(el => {
    if (el.tagName !== "BUTTON") el.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sel = Number(el.dataset.pick); render(lastR); }
    });
  });
}
document.addEventListener("app:result", e => render(e.detail));
if (window.__result) render(window.__result);
