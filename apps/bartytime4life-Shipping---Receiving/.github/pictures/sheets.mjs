// The two printed pages, US Letter. make.mjs turns each into docs/<name>.pdf.
import { badge, chip, icon, number } from "./diagrams.mjs";

const css = (text) => `<style>${text}</style>`;
const repo =
  "https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/bartytime4life-Shipping---Receiving";
const contact = "https://bartaaisolutions.com/#contact";

const sheet = css(`
  @page{size:Letter;margin:0}
  #picture{width:816px;height:1056px;padding:0;border-radius:0;background:#fff;display:flex;flex-direction:column}
  body{font-size:13.5px;line-height:1.42;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  a{color:inherit}h2{font-size:15.5px;line-height:1.25}h3{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--deep)}
  .card{border-radius:11px;padding:15px 17px}
  .badge{width:34px;height:34px;border-radius:9px}.badge svg{width:20px;height:20px}
  .chip{font-size:12px;padding:3px 9px 2px}.chip.number{font-size:12px;border-radius:6px}`);

// For someone who has never seen the app.
const brief = ({ screens }) => {
  const reason = (name, heading, text) =>
    `<div class="card">${badge(name)}<h2>${heading}</h2><p>${text}</p></div>`;
  const bar = (question, about, parts) => `<div class="ask">
    <h2>${question}</h2><p class="muted">${about}</p>
    <div class="bar">${parts.map(([n, tone]) => `<span class="${tone}" style="flex:${n} 1 0">${n}</span>`).join("")}</div>
    <div class="labels">${parts.map(([, tone, name]) => `<span><i class="key ${tone}"></i>${name}</span>`).join("")}</div></div>`;
  const stop = (app, numbers, text, ours) =>
    `<div class="stop ${ours ? "ours" : ""}"><b>${app}</b><div>${numbers.map(number).join("")}</div><p>${text}</p></div>`;
  const list = (heading, items) =>
    `<div><h3>${heading}</h3><ul>${items.map((t) => `<li>${icon("check")}<span>${t}</span></li>`).join("")}</ul></div>`;
  return `${sheet}${css(`
    header{position:relative;height:300px;overflow:hidden;color:#fff;background:radial-gradient(720px 420px at 86% 8%,#14535a 0,#112c40 46%,#0e1a2d 100%)}
    header .words{position:absolute;left:44px;top:34px;width:296px}
    header h1{font-size:38px;line-height:1.04;letter-spacing:-.035em}
    header .lead{margin-top:13px;color:#c5d3e4;font-size:15.5px;line-height:1.42}
    .tag{display:inline-flex;align-items:center;gap:8px;padding:4px 12px 4px 9px;border-radius:30px;background:rgb(95 208 191/16%);color:#8fe6d8;font-weight:600;font-size:13px;margin-bottom:14px}
    .tag svg{width:18px;height:18px}
    header .window{position:absolute;left:366px;top:34px;width:310px;border:0;border-radius:9px 9px 0 0;box-shadow:none}
    header .phone{position:absolute;left:690px;top:84px;width:112px;border-width:12px 5px 5px;border-radius:19px;box-shadow:none}header .phone img{border-radius:0}
    main{flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:26px 44px 18px}
    .three{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.three .card{background:var(--page);border:0}.three h2{margin:10px 0 4px}
    .two{display:grid;grid-template-columns:1fr 1fr;gap:30px}
    .ask .bar{height:22px;margin:9px 0 7px}.ask .bar span{font-size:12.5px;border-radius:4px;padding-top:1px}
    .labels{display:flex;gap:14px;font-size:12px}.key{width:10px;height:10px;border-radius:3px;margin-right:6px}
    .trip{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:9px}
    .stop{border:1px solid var(--line);border-radius:10px;padding:10px 11px}.stop b{font-size:12.5px}.stop div{display:flex;gap:5px;margin:6px 0}.stop p{font-size:12px;line-height:1.35;color:var(--muted)}
    .stop.ours{background:var(--navy);border-color:var(--navy);color:#fff}.stop.ours p{color:#d5deea}.stop.ours .chip.number{background:#5fd0bf;color:#08251f}
    ul{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:5px}li{display:flex;gap:9px;align-items:center}li svg.icon{width:17px;height:17px;stroke-width:2.4;color:var(--green)}
    .honest{font-size:11.5px;line-height:1.4;color:var(--muted)}
    footer{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:15px 44px;background:var(--navy);color:#fff}
    footer b{font-size:15px}footer p{font-size:12.5px;color:#c5d3e4}footer .call{padding:9px 17px;border-radius:9px;background:#5fd0bf;color:#08251f;font-weight:700;text-decoration:none;white-space:nowrap}`)}
  <header>
    <div class="words"><span class="tag">${icon("truck")}Shipping &amp; Receiving</span>
      <h1>Every box in. Every box out.</h1>
      <p class="lead">A dock app for small makers and distributors. See what’s coming, what’s here and what has to go out.</p></div>
    <div class="window"><img src="${screens.briefWindow}" alt="The list of expected orders"></div>
    <div class="phone"><img src="${screens.heroPhone}" alt="The list of sales to ship, on a phone"></div>
  </header>
  <main>
    <section class="three">
      ${reason("box", "Count, don’t type", "Orders and sales are already there. What people count goes on to stock and invoices.")}
      ${reason("lock", "Nothing is packed twice", "Packed units are held for their order. Nobody can pack more than was sold.")}
      ${reason("alert", "It spots a mismatch", "22 arrived, 24 posted? It shows both numbers and opens the record.")}
    </section>
    <section class="two">
      ${bar(
        "Is it here yet?",
        "60 brake sets ordered from Prairie Drivetrain",
        [
          [24, "done", "in stock"],
          [24, "waiting", "counted, not posted"],
          [12, "left", "still expected"],
        ],
      )}
      ${bar(
        "Can it go out today?",
        "30 Trail 29 bikes sold to Riverbend Bikes",
        [
          [12, "done", "gone"],
          [6, "waiting", "packed"],
          [12, "left", "still to ship"],
        ],
      )}
    </section>
    <section>
      <h2>One order through the suite, without typing it twice</h2>
      <div class="trip">
        ${stop("Sales", ["SO-1001"], "4 bikes at $1,150")}
        ${stop("Demand Desk", ["DS-0001"], "Finds 6 wheels missing")}
        ${stop("Purchasing", ["PO-1002"], "Orders the wheels")}
        ${stop("The dock", ["AV-0001", "SH-0001"], "Wheels in, bikes out", true)}
        ${stop("Accounting", ["INV-1001"], "$4,600.00, from the shipment")}
      </div>
    </section>
    <section class="two">
      ${list("Yours, on your own PC", [
        "Windows 10 or later, and no cloud account",
        "Works when the internet doesn’t",
        "Phones and tablets use it in their browser",
        "A checked backup every day",
      ])}
      ${list("Start small", [
        `<a href="${repo}#try-it-in-two-minutes">Try the sample dock</a> in two minutes`,
        "Receive, with Purchasing Manager",
        "Ship, with the Production Demand Desk",
        "Add the other apps when you need them",
      ])}
    </section>
    <p class="honest">The business and numbers are made up. The order ran through the seven real apps on December 23, 2026. This is young software: installing on an office PC, and labels in the real UPS and FedEx programs, aren’t tested yet. US dollars only. <a href="${repo}#where-it-stands">What has been tested</a></p>
  </main>
  <footer><div><b>Barta AI Solutions</b><p>Tour and guides: <a href="${repo}">${repo.slice(8)}</a></p></div>
    <a class="call" href="${contact}">bartaaisolutions.com</a></footer>`;
};

// For the wall. The words match the buttons in the app.
const dockCard = () => {
  const job = (name, heading, page, steps, end) => `<section class="job">
    <div class="head">${badge(name, "navy")}<div><h2>${heading}</h2><p class="muted">${page}</p></div></div>
    <ol>${steps.map((t) => `<li><span>${t}</span></li>`).join("")}</ol>
    <p class="end">${end}</p></section>`;
  const row = (tag, tone, text) =>
    `<tr><td>${chip(tag, tone)}</td><td>${text}</td></tr>`;
  return `${sheet}${css(`
    body{font-size:15px}
    header{display:flex;justify-content:space-between;align-items:center;padding:18px 42px;background:var(--navy);color:#fff}
    header h1{font-size:31px}header p{color:#c5d3e4;font-size:15px;margin-top:2px}header .badge{width:50px;height:50px;background:rgb(95 208 191/18%);color:#8fe6d8}header .badge svg{width:32px;height:32px}
    main{flex:1;display:flex;flex-direction:column;justify-content:space-between;padding:24px 42px 24px}
    .jobs{display:grid;grid-template-columns:1fr 1fr;gap:26px}
    .job{display:flex;flex-direction:column;border:2px solid var(--navy);border-radius:14px;padding:16px 20px 15px}
    .job h2{font-size:22px}.job .badge{width:44px;height:44px}.job .badge svg{width:26px;height:26px}.job .muted{font-size:14px}
    ol{list-style:none;counter-reset:n;margin:13px 0 12px;padding:0;display:grid;gap:8px}
    ol li{counter-increment:n;display:flex;gap:12px}
    ol li::before{content:counter(n);flex:none;width:27px;height:27px;border-radius:50%;background:var(--mint);color:var(--deep);font-weight:700;display:flex;align-items:center;justify-content:center}
    ol span{padding-top:2px}.end{margin-top:auto;padding-top:10px;border-top:1px solid var(--line);font-size:14px;color:var(--muted)}
    .pair{display:grid;grid-template-columns:1fr 1fr;gap:26px}.pair h3,.tags h3{font-size:13px;margin-bottom:5px}
    table{width:100%;border-collapse:collapse}td{padding:6px 0;border-top:1px solid var(--line);vertical-align:middle}td:first-child{width:228px}.chip{font-size:13.5px;padding:4px 11px 3px}
    .ask{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:8px 14px;align-items:end;padding:15px 20px;border-radius:12px;background:var(--page)}
    .ask b{white-space:nowrap}.ask i{border-bottom:1.5px solid #8494a8;height:21px}`)}
  <header><div><h1>At the dock</h1><p>Shipping &amp; Receiving on one page. Hang it by the door.</p></div>${badge("truck")}</header>
  <main>
    <div class="jobs">
      ${job(
        "box",
        "A box arrives",
        "Expected",
        [
          "Find the order, vendor or item",
          "Press <b>Record arrival</b>",
          "Enter what you <b>counted</b>, and how many of those are damaged",
          "Add lot or serial numbers if it asks",
          "Press <b>Save arrival</b>, and write the <b>AV</b> number on the packing slip",
        ],
        "It isn’t in stock yet. Someone posts it in Purchasing Manager.",
      )}
      ${job(
        "truck",
        "A box leaves",
        "To ship",
        [
          "Find the sale, and press <b>Ship</b>",
          "Check the address, and enter how many go",
          "Tick <b>Packed, but not picked up yet</b> if it waits for the driver",
          "Press <b>Save shipment</b>, and write the <b>SH</b> number on the box",
          "When the driver has it: <b>Shipments</b>, then <b>Mark as shipped</b>",
        ],
        "If it won’t let the box go, read why. The sale may have changed.",
      )}
    </div>
    <div class="pair">
      <div><h3>A customer sends it back</h3><p><b>Shipments</b>, find it, then <b>Customer returned goods</b>. Say how many are damaged.</p></div>
      <div><h3>It goes back to the vendor</h3><p><b>Arrivals</b>, find it, then <b>Return to vendor</b>.</p></div>
    </div>
    <div class="tags"><h3>What the tags mean</h3><table>
      ${row("Waiting to be posted", "amber", "Counted here. Not in stock until someone posts it")}
      ${row("Posted as GR-…", "green", "In stock")}
      ${row("Packed, waiting for pickup", "amber", "Held for that order until the driver comes")}
      ${row("Shipped", "green", "The driver has it")}
    </table></div>
    <div class="pair">
      <div><h3>You made a mistake</h3><p>Open the record, choose <b>Cancel this …</b>, say why, and enter it again.</p></div>
      <div><h3>More came than was ordered</h3><p>Count again, enter what’s there and tick <b>More arrived than expected</b>.</p></div>
    </div>
    <div class="ask"><b>Open the app at</b><i></i><b>Ask</b><i></i><b>Phone</b><i></i><b>Stuck?</b><span>Press <b>Help</b> at the top of the page</span></div>
  </main>`;
};

export const sheets = {
  brief: ["Shipping & Receiving in one page", brief],
  "dock-card": ["At the dock: Shipping & Receiving on one page", dockCard],
};
