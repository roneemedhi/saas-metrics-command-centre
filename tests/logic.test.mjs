import test from "node:test";
import assert from "node:assert";
import {CONFIG,compute} from "../src/logic.js";
import {CATEGORIES,TERMS,searchConcepts,conceptDetail} from "../src/concepts.js";
test("compute returns score, kpis, rows, recs",()=>{
  const r=compute(CONFIG.defaults);
  assert.ok(r.score>=0&&r.score<=100);assert.ok(r.kpis.length>=3);assert.ok(r.rows.length>=3);assert.ok(r.recs.length>=3);assert.ok(r.series.length>=3);
});
test("atlas covers full taxonomy",()=>{
  assert.equal(CATEGORIES.length,12);assert.ok(TERMS.length>=710);
  assert.ok(searchConcepts("agent",-1).length>5);
  assert.ok(searchConcepts("",0).length>10);
  const d=conceptDetail(TERMS[0][0],TERMS[0][1],TERMS);
  assert.ok(d.definition&&d.why&&d.example&&d.risk&&d.related.length);
});
test("config has no payments",()=>{assert.ok(!JSON.stringify(CONFIG).toLowerCase().includes("razorpay"))});
