// Build the offline product demonstration from two runs of the same shop.
const fs = require("node:fs");
const path = require("node:path");
const Ops = require("../../core/operations.js");
const {config, actions} = require("./sample-desk.cjs");
const shop = actions.reduce((desk, action) => Ops.change(desk, action), Ops.create(config));

function scenario(supply) {
  const desk = structuredClone(shop);
  desk.config.policy.supply = supply;
  const {result, proposals} = Ops.analyze(desk);
  const rows = result.allocations;
  const sum = items => items.reduce((n,r) => n + r.qty, 0);
  const total = sum(rows);
  const open = rows.filter(r => r.status === "Unscheduled");
  const weeks = Array.from({length:config.horizon - shop.config.currentWeek + 1}, (_,i) => {
    const week = i + shop.config.currentWeek;
    const due = rows.filter(r => r.due === week);
    return {week, due:sum(due), open:sum(open.filter(r => r.due === week))};
  });
  return {total, scheduled:total-sum(open), open:sum(open), weeks,
    parts:config.products.map(p => [p.name,sum(open.filter(r => r.name === p.name))]),
    proposals, lines:result.rows.filter(r => !r.make && r.net).length};
}

const firm = scenario("firm"), planned = scenario("planned");
const num = n => n.toLocaleString("en-US");
const money = n => "$"+num(Math.round(n/100));
function bar(s, y, label) {
  const width = 684 * s.scheduled / s.total;
  return `<text x="44" y="${y}" font-size="21">${label}</text>
  <text x="914" y="${y}" text-anchor="end" font-size="20" fill="#ccf6df">${s.scheduled} of ${s.total} scheduled</text>
  <rect x="44" y="${y+16}" width="684" height="32" rx="5" fill="url(#lines)"/>
  <rect x="44" y="${y+16}" width="${width}" height="32" rx="5" fill="#66dfb0"/>
  <text x="914" y="${y+40}" text-anchor="end" font-size="18" fill="#ffe1a0">${s.open} unscheduled</text>`;
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 378" role="img" aria-labelledby="t d" font-family="Segoe UI,Arial,sans-serif" fill="#fff">
<title id="t">How much of the plan depends on new purchases?</title>
<desc id="d">Smoky Hill Cycles can schedule ${firm.scheduled} bikes with confirmed supply or ${planned.scheduled} with planned purchases.</desc>
<defs><pattern id="lines" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(36)"><rect width="9" height="9" fill="#5a4c34"/><path d="M0 0V9" stroke="#f1bc60" stroke-width="4"/></pattern></defs>
<rect width="960" height="378" rx="16" fill="#103637"/>
<text x="44" y="42" fill="#8ee5bf" font-size="15" letter-spacing="2">SMOKY HILL CYCLES   /   SAMPLE PRODUCTION PLAN</text>
<text x="42" y="92" font-size="36" font-weight="700">How many bikes need new purchases?</text>
${bar(firm,148,"Stock and confirmed receipts only")}
${bar(planned,245,"If proposed purchases arrive on time")}
<path d="M44 318H914" stroke="#41706a"/>
<text x="44" y="353" font-size="18" fill="#def5ed">${planned.lines} proposed orders   /   ${money(planned.proposals)} at standard cost   /   Requires buyer approval</text>
</svg>
`;
const html = fs.readFileSync(path.join(__dirname,"compare.html"),"utf8").replaceAll("\r\n","\n")
  .replace("/*data*/", JSON.stringify({firm,planned}));
const files = {"img/supply.svg":svg,"compare.html":html};
if(require.main === module) for(const [name,body] of Object.entries(files))
  fs.writeFileSync(path.join(__dirname,"../../docs",name),body);
module.exports = {files, firm, planned};
