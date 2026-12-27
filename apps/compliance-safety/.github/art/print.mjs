// Make docs/banner.png and docs/brief.pdf. Renew the screenshots first, because both show them.
//   node scripts/layouts.mjs --screens && node .github/art/print.mjs     (needs Playwright with Chromium)
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {root} from './kit.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const docs=name=>join(root,'docs',name)
const picture=name=>'data:image/png;base64,'+readFileSync(docs(name)).toString('base64')
const wide=picture('workspace.png'), phone=picture('mobile.png')
const page=(css,body)=>`<!doctype html><html lang="en"><meta charset="utf-8"><title>Compliance &amp; Safety · Customer brief</title><style>
*{box-sizing:border-box;margin:0}body{font-family:Inter,"Segoe UI",system-ui,sans-serif;color:#122e48;print-color-adjust:exact}
${css}</style>${body}`

const banner=page(`
body{width:1050px;background:none}
main{height:382px;border-radius:14px;overflow:hidden;position:relative;color:#fff;padding:96px 48px;
  background:radial-gradient(#ffffff1c 1px,transparent 1.4px) 0 0/17px 17px,radial-gradient(circle at 72% 100%,#106482,#122e48 62%)}
small{display:block;font-size:12.5px;font-weight:700;letter-spacing:.16em;color:#76dfcb}
h1{font-size:44px;letter-spacing:-.045em;margin:20px 0 14px}h2{font-size:22px;letter-spacing:-.02em}p{font-size:17px;line-height:1.45;color:#dcebf0;width:390px;margin-top:8px}
img{position:absolute;border:7px solid #0b1a24;box-shadow:0 14px 34px #0006}
.wide{left:546px;top:40px;width:462px;height:306px;object-fit:cover;object-position:top;border-radius:14px}
.phone{left:908px;top:136px;width:116px;height:228px;object-fit:cover;object-position:top;border-radius:15px;border-width:5px}`,
`<main><small>BUSINESS SUITE &nbsp;/&nbsp; FOLLOW-UP REGISTER</small><h1>Compliance &amp; Safety</h1><h2>Who owns the next inspection?</h2>
<p>Inspections, injuries, training and chemicals. Every open record has an owner and a date.</p>
<img class="wide" src="${wide}"><img class="phone" src="${phone}"></main>`)

const brief=page(`
@page{size:Letter;margin:0}
body{padding:42px 43px;font-size:14.5px;line-height:1.5}
header,footer{display:flex;justify-content:space-between;align-items:center}
header{border-bottom:2px solid #106482;padding-bottom:14px;font-weight:700;font-size:17px}header small{font-size:10.5px;letter-spacing:.13em;color:#106482}
h1{font-size:32px;letter-spacing:-.04em;margin:18px 0 6px}.lead{font-size:16px}
.shots{background:#e2f1fa;border-radius:12px;display:flex;justify-content:center;gap:16px;padding:14px;margin:18px 0}
.shots img{height:262px;object-fit:cover;object-position:top;border-radius:8px}.shots img:first-child{width:430px}.shots img:last-child{width:142px}
section{display:grid;grid-template-columns:repeat(3,1fr);gap:18px 16px}
section div{border-top:2px solid #106482;padding-top:10px}h2{font-size:15.5px;line-height:1.3;margin-bottom:5px}
aside{background:#e2f1fa;border-radius:12px;padding:14px 16px;margin:20px 0 16px}
.fine{font-size:12px;color:#465c62}footer{border-top:1px solid #bcd;margin-top:14px;padding-top:10px;font-size:12.5px}a{color:#106482;font-weight:700}`,
`<header>Compliance &amp; Safety <small>BUSINESS SUITE &nbsp;/&nbsp; FOLLOW-UP REGISTER</small></header>
<h1>When is the next review due?</h1>
<p class="lead">Maya owns inspection CS-0002. It was due yesterday and repeats every 30 days after closure. Follow the sample record to see what it takes to close it.</p>
<div class="shots"><img src="${wide}"><img src="${phone}"></div>
<section>
<div><h2>1. Find the owner</h2><p>Choose Overdue and open Press guard inspection. Check the location, reference PR-01 and owner Maya Chen.</p></div>
<div><h2>2. Finish the checklist</h2><p>One item is a problem and one has no answer. Every item needs an answer before the inspection can close.</p></div>
<div><h2>3. Check the next date</h2><p>Close it with a note about the evidence. The next inspection is due 30 days later, with the same checklist.</p></div>
<div><h2>Injuries</h2><p>A few questions apply the federal recordkeeping rule. The record shows any deadline for telling OSHA.</p></div>
<div><h2>Training and chemicals</h2><p>See whose training is missing or expired, and which products have no safety data sheet.</p></div>
<div><h2>Who can see what</h2><p>Everyone signs in. An owner decides who can open the injury records.</p></div>
</section>
<aside><h2>Try it with your team</h2><p>Choose a recurring review. Ask one operator to find the owner, explain the last change and find the next date without opening a spreadsheet.</p></aside>
<p class="fine">The register records follow-up. A closed entry alone cannot establish compliance. The sample has no sign-in, so use fictional, non-sensitive data for the demo.</p>
<footer><span>Fictional demo data · Desktop and phone layouts</span><a href="https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/compliance-safety/docs/tour.md">Open the customer tour →</a></footer>`)

const browser=await chromium.launch()
const tab=await browser.newPage({viewport:{width:1050,height:382},deviceScaleFactor:2})
await tab.setContent(banner)
await tab.screenshot({path:docs('banner.png'),omitBackground:true})
await tab.setContent(brief)
await tab.pdf({path:docs('brief.pdf'),preferCSSPageSize:true,printBackground:true})
await browser.close()
