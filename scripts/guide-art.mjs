// Regenerate the two figures from the bundled sample. No site or environment input.
import {writeFileSync, mkdirSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {demoSnapshot} from '../src/demo.mjs';
import {buildReport} from '../src/report.mjs';

const report=buildReport(demoSnapshot(),{demo:true});
const order=report.orders.find(row=>row.po==='PO-4002');
const sale=report.dispatch.find(row=>row.id==='DS-2002');
// Keep the editorial copy and its quantitative claims consistent with the demo.
assert.deepEqual([order.qty,order.dock,order.receipts,order.billed,order.price],[48,36,36,42,8700]);
assert(report.findings.some(row=>row.code==='R07' && row.refs.includes(order.po) && row.detail.includes('$98.00')));
assert.deepEqual([sale.qty,sale.shipped,sale.fulfilled,sale.packed,sale.remaining],[30,10,6,2,18]);
const dir=new URL('../docs/images/',import.meta.url);
mkdirSync(dir,{recursive:true});
function figure(name,height,title,description,body){
  writeFileSync(new URL(name+'.svg',dir),`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}" viewBox="0 0 1200 ${height}" role="img" aria-labelledby="title desc">
<title id="title">${title}</title><desc id="desc">${description}</desc>
<g font-family="Arial,Helvetica,sans-serif">${body}</g>
</svg>\n`);
}
function label(x,y,s,size,color,weight=400,anchor='start',spacing=0){
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="${spacing}">${s}</text>\n`;
}
const ink='#102d3c',mint='#99f1dc',white='#ffffff',orange='#ffab72';
const cube=(x,y,colors)=>`<g transform="translate(${x} ${y})" stroke="#102f3d" stroke-width="2.5" stroke-linejoin="round">
<path fill="${colors[1]}" d="M-52 0 0 24V50L-52 26Z"/>
<path fill="${colors[2]}" d="M0 24 52 0V26L0 50Z"/>
<path fill="${colors[0]}" d="M-52 0 0 -24 52 0 0 24Z"/>
<path fill="none" stroke="#fff" opacity=".35" d="M-26 -12 26 12V37"/></g>\n`;
const columns=[['Ordered',order.qty,['#a4c5d8','#668fa8','#406981']],['Received',order.receipts,[mint,'#32bcaa','#0d857f']],['Billed',order.billed,[orange,'#ee8256','#bb573a']]];
let stacks='';
for(const [i,[name,n,colors]] of columns.entries()){
  assert.equal(n%6,0);
  const x=744+i*159;
  for(let j=0;j<n/6;j++)stacks+=cube(x,242-j*26,colors);
  stacks+=label(x,338,n,38,colors[0],700,'middle')+label(x,364,name,20,white,400,'middle');
}
figure('operations',410,'Operations | A purchase review','Sample order PO-4002. Each crate represents six wheels. 48 ordered, 36 received and 42 billed.',
`<defs><linearGradient id="bg" x2="1" y2=".35"><stop stop-color="#0b2333"/><stop offset="1" stop-color="#163e4b"/></linearGradient>
<pattern id="grid" width="104" height="48" patternUnits="userSpaceOnUse"><path d="M0 0 104 48M104 0 0 48" stroke="#9de4de" stroke-opacity=".13"/></pattern></defs>
<rect width="1200" height="410" rx="20" fill="url(#bg)"/>
<path d="M610 0H1180Q1200 0 1200 20V292H610Z" fill="url(#grid)"/>
<g transform="translate(56 47) scale(1.2)"><path d="M18 1 34 9.5 18 18 2 9.5Z" fill="#ff9357"/><path d="m2 13 14.5 7.8V35L2 27.4Z" fill="#2fc1b5"/><path d="M34 13 19.5 20.8V35L34 27.4Z" fill="#a0e9dd"/></g>
${label(115,78,'OPERATIONS',20,mint,700,'start',4)}
${label(55,169,'The dock counted 36.',53,white,700,'start',-1.9)}
${label(55,232,'The bill says 42.',53,orange,700,'start',-1.9)}
${label(58,283,'Trace the difference from order to payment.',24,'#dce9ee')}
<path d="M58 320H552" stroke="#476272"/>
${label(58,359,'SAMPLE   /   PO-4002',16,mint,700,'start',2)}
${label(551,359,'1 crate = 6 wheels',17,'#dce9ee',400,'end')}
${stacks}`);

const segments=[
 ['Desk confirmed',sale.fulfilled,'#145568'],
 ['Awaiting Desk',sale.shipped-sale.fulfilled,'#137e78'],
 ['Packed',sale.packed,'#f6aa63'],
 ['Left to pack',sale.remaining,'#b9ebe2']
];

let offset=48, bars='';
for(const [i,[name,n,color]] of segments.entries()){
  const w=1104*n/sale.qty,x=48+280*i;
  bars+=`<rect x="${offset}" y="116" width="${w}" height="62" fill="${color}" stroke="#f6faf9" stroke-width="3"/>`+
    label(offset+w/2,156,n,25,i<2?white:ink,700,'middle')+
    `<rect x="${x}" y="212" width="16" height="16" rx="3" fill="${color}"/>`+label(x+25,227,name,20,ink,700);
  offset+=w;
}
assert.equal(Math.round(offset),1152);
figure('dispatch',302,'How many bikes are left to pack?','Thirty sold. Six shipped and confirmed, four shipped awaiting Desk, two packed, eighteen left to pack.',
`<rect width="1200" height="302" fill="#f6faf9" rx="18"/>
${label(48,44,'OUTBOUND    /    SAMPLE DS-2002',16,'#006e66',700,'start',2)}
${label(48,89,'Where are the 30 bikes?',34,ink,700,'start',-1)}
${label(1152,87,'18 left to pack',29,'#006e66',700,'end')}
${bars}
${label(48,271,'The first 10 bikes have shipped. The six already counted by Demand Desk are part of that ten.',21,'#405e6a')}`);
