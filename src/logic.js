export const CONFIG={
 "name": "SaaS Metrics Command Centre",
 "repo": "saas-metrics-command-centre",
 "tag": "One operating view for SaaS and AI cost",
 "live": "https://saasmetrics.productbyronee.me/",
 "fields": [
  {
   "k": "mrr",
   "l": "MRR USD",
   "t": "number",
   "mn": 0,
   "mx": 1000000,
   "st": 1000,
   "d": 50000,
   "u": "",
   "o": []
  },
  {
   "k": "growth",
   "l": "Monthly growth %",
   "t": "number",
   "mn": -20,
   "mx": 50,
   "st": 1,
   "d": 8,
   "u": "",
   "o": []
  },
  {
   "k": "churn",
   "l": "Monthly churn %",
   "t": "number",
   "mn": 0,
   "mx": 30,
   "st": 0.5,
   "d": 4,
   "u": "",
   "o": []
  },
  {
   "k": "activation",
   "l": "Activation %",
   "t": "range",
   "mn": 0,
   "mx": 100,
   "st": 5,
   "d": 45,
   "u": 50,
   "o": []
  },
  {
   "k": "support",
   "l": "Support tickets per 100 users",
   "t": "number",
   "mn": 0,
   "mx": 100,
   "st": 1,
   "d": 18,
   "u": "",
   "o": []
  },
  {
   "k": "aicost",
   "l": "AI cost % of revenue",
   "t": "range",
   "mn": 0,
   "mx": 60,
   "st": 1,
   "d": 12,
   "u": 50,
   "o": []
  }
 ],
 "defaults": {
  "mrr": 50000,
  "growth": 8,
  "churn": 4,
  "activation": 45,
  "support": 18,
  "aicost": 12
 },
 "chips": [
  "activation",
  "retention",
  "churn",
  "unit economics",
  "cost per successful outcome",
  "north-star metric"
 ]
}
export function clamp(x,lo,hi){const n=Number(x);return Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):lo}
// Every input is limited to its stated field range (MRR 0 to 1,000,000 USD,
// percentages to their own ranges) before any maths, so wild or stored
// values can never produce NaN, Infinity or a negative bar.
export function sanitizeInputs(v){const out={...CONFIG.defaults};if(v&&typeof v==='object'){for(const f of CONFIG.fields){if(f.k in v)out[f.k]=clamp(v[f.k],f.mn,f.mx)}}return out}
export function compute(input){const v=sanitizeInputs(input);
const score=Math.round(clamp(50+v.growth*2-v.churn*4+v.activation*.3-v.support*.4-v.aicost*.5,5,98));
const proj=Math.round(v.mrr*Math.pow(1+(v.growth-v.churn)/100,6));
const rows=[['MRR','$'+v.mrr.toLocaleString(),'Now',''],['6-month projection','$'+proj.toLocaleString(),v.growth>v.churn?'Growing':'Shrinking','Net of churn'],['Activation',v.activation+'%',v.activation>=50?'Healthy':'Fix onboarding',''],['AI cost',v.aicost+'% revenue',v.aicost<=15?'Controlled':'Optimise routing','']];
const recs=[v.churn>5?'Churn is the leak, fix retention before acquisition.':'Retention is workable, push activation next.','Track AI cost per successful outcome weekly.','Alert on churn, activation and AI cost, review every Monday.'];
return {score,verdict:score>=75?'Healthy SaaS':score>=55?'Watch the leaks':'Fix fundamentals',kpis:[['MRR','$'+v.mrr.toLocaleString()],['6-mo MRR','$'+proj.toLocaleString()],['Net growth',(v.growth-v.churn)+'%']],series:[['Growth',clamp(v.growth*4,0,100)],['Retention',clamp(100-v.churn*5,0,100)],['Activation',clamp(v.activation,0,100)],['Support health',clamp(100-v.support*2,0,100)],['AI margin',clamp(100-v.aicost*2,0,100)]],rows,recs}
}
