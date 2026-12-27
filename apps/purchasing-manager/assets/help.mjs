// The help guides: which there are, how their Markdown becomes a page and how
// they are searched. The app, the wiki and the tests all read this one list.

// In reading order: file, title, icon, group and what it is for.
export const guides = [
  [
    "help/getting-started.md",
    "Getting started",
    "rocket",
    "Start here",
    "Create your workspace, bring in your lists and place the first order.",
  ],
  [
    "help/how-it-works.md",
    "How a purchase moves",
    "route",
    "Start here",
    "From the first request to the goods on the shelf and the paid bill.",
  ],
  [
    "help/tour.md",
    "A tour of every screen",
    "map",
    "Start here",
    "What each page is for, who uses it and what to look at first.",
  ],
  [
    "help/requests-and-orders.md",
    "Requests and orders",
    "shopping-cart",
    "Buying",
    "Ask for goods, order them, follow the order and put mistakes right.",
  ],
  [
    "help/approvals.md",
    "Approvals and limits",
    "circle-check-big",
    "Buying",
    "Who has to agree, spending limits and working on your own.",
  ],
  [
    "help/suppliers.md",
    "Suppliers and scorecards",
    "building-2",
    "Buying",
    "Keep supplier records, see who delivers and qualify new ones.",
  ],
  [
    "help/sourcing-and-contracts.md",
    "Quotes and contracts",
    "file-signature",
    "Buying",
    "Compare competing quotes, award the work and hold agreed prices.",
  ],
  [
    "help/supplier-portal.md",
    "The supplier portal",
    "store",
    "Buying",
    "Give a supplier a private view of its own orders.",
  ],
  [
    "help/for-suppliers.md",
    "For suppliers",
    "handshake",
    "Buying",
    "The short guide your suppliers see when they sign in.",
  ],
  [
    "help/receiving-and-quality.md",
    "Receiving and quality",
    "package-check",
    "Stock and planning",
    "Book in deliveries, inspect them and send bad goods back.",
  ],
  [
    "help/inventory.md",
    "Stock, counts and value",
    "boxes",
    "Stock and planning",
    "Items, automatic reordering, warehouses, lots, counts and cost.",
  ],
  [
    "help/planning.md",
    "Demand and capacity",
    "chart-column",
    "Stock and planning",
    "Plan production, sense demand and check that it can be built.",
  ],
  [
    "help/risk.md",
    "Risk and recovery",
    "radar",
    "Stock and planning",
    "Spot supply problems early, test the what-ifs and prepare a plan.",
  ],
  [
    "help/budgets-and-reports.md",
    "Budgets and reports",
    "wallet",
    "Stock and planning",
    "Keep departments inside their budget and see where the money goes.",
  ],
  [
    "help/install.md",
    "Install and update",
    "hard-drive-download",
    "Running it",
    "Put it on a Windows PC, alone or with the whole suite.",
  ],
  [
    "help/uninstall.md",
    "Uninstall",
    "trash-2",
    "Running it",
    "Take it off a PC completely, and keep the records if you want them.",
  ],
  [
    "help/connect-the-suite.md",
    "Connect the suite",
    "network",
    "Running it",
    "Share orders, stock, deliveries and bills with the other apps.",
  ],
  [
    "help/people-and-access.md",
    "People and access",
    "users-round",
    "Running it",
    "Accounts, the ten roles, passwords and the activity record.",
  ],
  [
    "help/other-devices.md",
    "Use it from other devices",
    "monitor-smartphone",
    "Running it",
    "Let the team sign in from their own computers and phones.",
  ],
  [
    "help/backups.md",
    "Backups and restoring",
    "database-backup",
    "Running it",
    "What is copied, where it goes and how to get it back.",
  ],
  [
    "help/configuration.md",
    "Every setting",
    "sliders-horizontal",
    "Running it",
    "What you can change in the app and what the server reads at start.",
  ],
  [
    "help/security.md",
    "Security and privacy",
    "shield-check",
    "Running it",
    "How records are protected and what ever leaves the computer.",
  ],
  [
    "help/troubleshooting.md",
    "When something goes wrong",
    "life-buoy",
    "Running it",
    "The messages you may see and what to do about each one.",
  ],
  [
    "help/questions.md",
    "Common questions",
    "message-circle-question",
    "Running it",
    "Short answers to what people ask first.",
  ],
  [
    "help/glossary.md",
    "Glossary",
    "book-a",
    "Running it",
    "The words and record numbers used in the app.",
  ],
  [
    "reference/buying.md",
    "Buying in detail",
    "book-open-text",
    "Reference",
    "Exact rules for approvals, quotes, contracts, suppliers and quality.",
  ],
  [
    "reference/stock.md",
    "Stock in detail",
    "book-open-text",
    "Reference",
    "Exact rules for reordering, costs, bins, counts and traceability.",
  ],
  [
    "reference/planning-and-risk.md",
    "Planning and risk in detail",
    "book-open-text",
    "Reference",
    "How forecasts, capacity, risk scores and the digital twin are worked out.",
  ],
  [
    "reference/money.md",
    "Budgets and money in detail",
    "book-open-text",
    "Reference",
    "Budget rules, exchange rates and the finance pages of the demo.",
  ],
  [
    "reference/shared-files.md",
    "Shared files in detail",
    "book-open-text",
    "Reference",
    "What is written to the shared folder and what is read from it.",
  ],
].map(([file, title, icon, group, about]) => ({
  id: file.match(/([\w-]+)\.md$/)[1],
  file,
  title,
  icon,
  group,
  about,
}));

// The guide that explains each page of the app, and the heading to start at.
export const topics = {
  Overview: "tour/overview",
  "Control tower": "risk/control-tower",
  Demand: "planning/demand-desk",
  Forecast: "planning/demand-intelligence",
  Requisitions: "requests-and-orders/ask-for-goods",
  Sourcing: "sourcing-and-contracts/ask-for-competing-quotes",
  "Purchase orders": "requests-and-orders/order-goods",
  Approvals: "approvals",
  Suppliers: "suppliers/supplier-records",
  Scorecards: "suppliers/scorecards",
  Contracts: "sourcing-and-contracts/contracts",
  Receiving: "receiving-and-quality/book-in-a-delivery",
  Quality: "receiving-and-quality/inspect-goods",
  Inventory: "inventory/items",
  Traceability: "inventory/lots-serial-numbers-and-barcodes",
  Counts: "inventory/counts",
  Valuation: "inventory/what-the-stock-is-worth",
  Warehouses: "inventory/warehouses-and-bins",
  Invoices: "requests-and-orders/bills",
  Budgets: "budgets-and-reports/budgets",
  Reports: "budgets-and-reports/reports",
  Activity: "people-and-access/the-activity-record",
  Settings: "configuration/in-the-app",
};

// Turns the addresses inside a guide into ones that work in the app. A page
// that is not a guide opens on GitHub.
export const addresses = (guide) => {
  const from = (base, href) => new URL(href, base + guide.file);
  return {
    link(href) {
      if (/^https?:/.test(href)) return href;
      const [file, part] = href.split("#");
      const path = file
        ? from("http://app/", file).pathname.slice(1)
        : guide.file;
      const to = guides.find((g) => g.file === path);
      return to
        ? "#Help/" + to.id + (part ? "/" + part : "")
        : from(source + "blob/main/docs/", href).href;
    },
    image: (src) => from("http://app/docs/", src).pathname,
  };
};
export const source = "https://github.com/bartytime4life/B.A.R.T.A/tree/main/apps/purchasing-manager";

const esc = (v) =>
  String(v).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt() + ";");

// The name GitHub gives a heading in a link.
export const slug = (text) =>
  plain(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\- ]/gu, "")
    .replaceAll(" ", "-");

const marks = new RegExp(
  [
    "(?<tick>`+)(?<code>.+?)\\k<tick>(?!`)",
    "!\\[(?<alt>[^\\]]*)\\]\\((?<image>[^)\\s]+)\\)",
    "\\[(?<text>[^\\]]+)\\]\\((?<href>[^)\\s]+)\\)",
    "\\*\\*(?<strong>.+?)\\*\\*",
    "\\*(?<em>[^*\\s][^*]*)\\*",
    "<kbd>(?<key>[^<]+)</kbd>",
    "(?<br><br>)",
    "\\\\(?<char>[!-/:-@[-`{-~])",
  ].join("|"),
  "g",
);

// What a line of Markdown says, without its marks.
export const plain = (text) =>
  text.replace(marks, (...all) => {
    const m = all.at(-1);
    return (
      m.code ??
      m.key ??
      m.char ??
      (m.image ? "" : m.br ? " " : plain(m.text ?? m.strong ?? m.em))
    );
  });

const names = {
  note: ["Note", "info"],
  tip: ["Tip", "lightbulb"],
  important: ["Important", "message-square-warning"],
  warning: ["Warning", "triangle-alert"],
  caution: ["Caution", "octagon-alert"],
};

// Markdown as safe HTML. Only what the guides use is understood, and all other
// text is shown as it was typed. `link` and `image` turn the addresses that
// work on GitHub into ones that work here.
export function markdown(text, { link = (v) => v, image = (v) => v } = {}) {
  const inline = (s) => {
    let html = "",
      from = 0;
    for (const { 0: all, index, groups: m } of s.matchAll(marks)) {
      html += esc(s.slice(from, index));
      from = index + all.length;
      if (m.code) html += `<code>${esc(m.code)}</code>`;
      else if (m.image)
        html += `<img src="${esc(image(m.image))}" alt="${esc(m.alt)}" loading="lazy">`;
      else if (m.href) {
        const to = link(m.href);
        html +=
          to === null
            ? inline(m.text)
            : `<a href="${esc(to)}"${/^https?:/.test(to) ? ' target="_blank" rel="noopener"' : ""}>${inline(m.text)}</a>`;
      } else if (m.strong) html += `<strong>${inline(m.strong)}</strong>`;
      else if (m.em) html += `<em>${inline(m.em)}</em>`;
      else if (m.key) html += `<kbd>${esc(m.key)}</kbd>`;
      else html += m.br ? "<br>" : esc(m.char);
    }
    return html + esc(s.slice(from));
  };
  const cells = (line) =>
    line
      .trim()
      .replace(/^\||\|$/g, "")
      .split(/(?<!\\)\|/)
      .map((c) => inline(c.trim().replaceAll("\\|", "|")));
  const item = /^(?:[-*]|\d+\.) +/;
  function blocks(lines) {
    let html = "",
      i = 0;
    // The lines from here on that belong together.
    const take = (belongs) => {
      const start = i;
      while (i < lines.length && belongs(lines[i], i)) i++;
      return lines.slice(start, i);
    };
    while (i < lines.length) {
      const line = lines[i];
      const heading = line.match(/^(#{1,4}) +(.+)/);
      if (!line.trim()) i++;
      else if (line.startsWith("<!--")) {
        while (i < lines.length && !lines[i++].includes("-->"));
      } else if (line.startsWith("```")) {
        i++;
        html += `<pre><code>${esc(take((l) => !l.startsWith("```")).join("\n"))}</code></pre>`;
        i++;
      } else if (heading) {
        const level = heading[1].length;
        html += `<h${level} id="help-${slug(heading[2])}">${inline(heading[2])}</h${level}>`;
        i++;
      } else if (/^-{3,}$/.test(line)) {
        html += "<hr>";
        i++;
      } else if (line.startsWith(">")) {
        const inner = take((l) => l.startsWith(">")).map((l) =>
          l.replace(/^> ?/, ""),
        );
        const kind = names[inner[0].match(/^\[!(\w+)\]$/)?.[1].toLowerCase()];
        html += kind
          ? `<div class="callout ${kind[0].toLowerCase()}"><strong><i data-lucide="${kind[1]}"></i>${kind[0]}</strong>${blocks(inner.slice(1))}</div>`
          : `<blockquote>${blocks(inner)}</blockquote>`;
      } else if (line.startsWith("|") && /^\|[-:| ]+\|$/.test(lines[i + 1])) {
        const [head, , ...rows] = take((l) => l.startsWith("|"));
        html +=
          '<div class="scroll"><table><thead><tr>' +
          cells(head)
            .map((c) => `<th>${c}</th>`)
            .join("") +
          "</tr></thead><tbody>" +
          rows
            .map(
              (r) =>
                `<tr>${cells(r)
                  .map((c) => `<td>${c}</td>`)
                  .join("")}</tr>`,
            )
            .join("") +
          "</tbody></table></div>";
      } else if (item.test(line)) {
        const numbered = /^\d/.test(line);
        const same = (l) => item.test(l) && /^\d/.test(l) === numbered;
        // Indented lines, and blank ones before them, belong to the item above.
        const list = take(
          (l, n) =>
            same(l) ||
            /^\s+\S/.test(l) ||
            (!l.trim() && /^\s+\S/.test(lines[n + 1] ?? "")) ||
            (!l.trim() && same(lines[n + 1] ?? "")),
        );
        const items = [];
        for (const l of list)
          if (same(l)) items.push([l.replace(item, "")]);
          else items.at(-1).push(l.replace(/^ {1,4}/, ""));
        const loose = list.some((l) => !l.trim());
        const tag = numbered ? "ol" : "ul";
        html += `<${tag}>${items
          .map((one) => {
            const body = blocks(one);
            return `<li>${loose ? body : body.replace(/^<p>(.*?)<\/p>/s, "$1")}</li>`;
          })
          .join("")}</${tag}>`;
      } else {
        i++;
        const more = take(
          (l) =>
            l.trim() && !(/^(#{1,4} |```|>|\||<!--)/.test(l) || item.test(l)),
        );
        const words = [line, ...more].join(" ");
        const alone = /^!\[[^\]]*\]\([^)\s]+\)$/.test(words);
        html += `<p${alone ? ' class="shot"' : ""}>${inline(words)}</p>`;
      }
    }
    return html;
  }
  return blocks(text.replaceAll("\r", "").split("\n"));
}

// The parts of a guide: each heading with the plain words under it.
export function sections(text) {
  const list = [];
  let code = false;
  for (const line of text.replaceAll("\r", "").split("\n")) {
    if (line.startsWith("```")) code = !code;
    const heading = !code && line.match(/^(#{1,4}) +(.+)/);
    if (heading)
      list.push({
        level: heading[1].length,
        title: plain(heading[2]),
        slug: slug(heading[2]),
        text: "",
      });
    else if (list.length && !/^(```|\|[-:| ]+\|$|<!--)/.test(line))
      list.at(-1).text +=
        plain(line.replace(/^[>\s]*(\[!\w+\]|[-*] |\d+\. )?/, ""))
          .replace(/\s*\|\s*/g, " ")
          .trim() + " ";
  }
  return list;
}

// Words that say nothing about what is being looked for.
const small = new Set(
  "a an and are at can do does for from get how i if in is it me my of on or our the there this to we what when where which who why with you your".split(
    " ",
  ),
);

// The words of a question that say what it is about. "Returns" also finds "return".
export const terms = (query) => {
  const all = query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const main = all.filter((w) => !small.has(w));
  return (main.length ? main : all).map((w) =>
    w.length > 3 ? w.replace(/s$/, "") : w,
  );
};

// The sections that hold the most of these words, the best first, as long as they
// hold more than half. `library` lists each guide with its sections. Words in a
// title count for more than words in the text.
export function find(query, library, limit = 12) {
  const words = terms(query);
  if (!words.length) return [];
  const found = library
    .flatMap(({ guide, parts }) =>
      parts.map((part) => {
        const name = guide.title.toLowerCase(),
          title = part.title.toLowerCase(),
          text = part.text.toLowerCase();
        const score = words.map((w) =>
          title.includes(w)
            ? 9
            : name.includes(w)
              ? 4
              : text.includes(w)
                ? 1
                : 0,
        );
        const hits = score.filter(Boolean).length;
        if (hits <= words.length / 2) return null;
        const at = Math.max(
          0,
          Math.min(...words.map((w) => text.indexOf(w)).filter((n) => n >= 0)),
        );
        const from =
          Number.isFinite(at) && at > 60
            ? text.lastIndexOf(" ", at - 40) + 1
            : 0;
        const bit = part.text.slice(from, from + 170).trim();
        return {
          guide,
          part,
          hits,
          score:
            score.reduce((a, b) => a + b) +
            (part.level === 1 ? 1 : 0) -
            (guide.group === "Reference" ? 2 : 0),
          snippet:
            (from ? "… " : "") +
            bit +
            (part.text.length > from + 170 ? " …" : ""),
        };
      }),
    )
    .filter(Boolean);
  const most = Math.max(...found.map((f) => f.hits));
  return found
    .filter((f) => f.hits === most)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
