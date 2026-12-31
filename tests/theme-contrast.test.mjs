import assert from "node:assert";
// WCAG AA contrast for the semantic text pairs used in both themes.
function lum(hex) {
  const c = hex.replace('#','').match(/../g).map((v) => { v = parseInt(v,16)/255;
    return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); });
  return 0.2126*c[0] + 0.7152*c[1] + 0.0722*c[2];
}
function ratio(a,b) { const x=lum(a), y=lum(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); }
const pairs = [
  ["#0c2b1a", "#eef6f0"],
  ["#0c2b1a", "#f4faf6"],
  ["#0c2b1a", "#ffffff"],
  ["#33594a", "#eef6f0"],
  ["#33594a", "#f4faf6"],
  ["#33594a", "#ffffff"],
  ["#0a6b3c", "#eef6f0"],
  ["#0a6b3c", "#f4faf6"],
  ["#ffffff", "#0a6b3c"],
  ["#c8f7dc", "#030806"],
  ["#c8f7dc", "#060f0a"],
  ["#9fd8b8", "#030806"],
  ["#9fd8b8", "#060f0a"],
  ["#2ee66b", "#030806"],
  ["#03170a", "#2ee66b"],
  ["#c8f7dc", "#0a0f0d"]
];
for (const [fg,bg] of pairs) assert.ok(ratio(fg,bg) >= 4.5, `${fg} on ${bg} = ${ratio(fg,bg).toFixed(2)}`);
console.log("saas-metrics-command-centre theme contrast tests passed");
