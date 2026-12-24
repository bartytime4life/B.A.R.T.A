import { randomUUID } from "node:crypto";
import { check, stamp, text } from "./compliance.mjs";
import { day, committed } from "./model.mjs";
import { shift, calculate } from "./desk/planning.mjs";

const minute = 60000,
  hour = 60 * minute;
export const intelligenceActions = ["watchSite", "stopWatch", "reviewSignal"];
export function intelligenceAction(db, user, c) {
  const v = c.data || {};
  check(
    user.role === "Admin" ||
      (c.type === "reviewSignal" &&
        ["Buyer", "Planner", "Quality"].includes(user.role)),
    "Access denied.",
    403,
  );
  const sites = (db.watches ??= []);
  if (c.type === "watchSite") {
    const place = text(v.place, 70);
    check(
      /^[\p{L}\p{M} .'-]{3,70}$/u.test(place) && /\p{L}{3}/u.test(place),
      "Enter a public place name.",
    );
    const coordinate = (n, b) => {
      check(
        ["string", "number"].includes(typeof n) &&
          String(n).trim() &&
          Number.isFinite(+n) &&
          Math.abs(+n) <= b,
        "Check coordinates.",
      );
      return Math.round(+n * 1000) / 1000;
    };
    const lat = coordinate(v.lat, 90),
      lon = coordinate(v.lon, 180);
    const skus = [
      ...new Set(
        text(v.skus, 1000)
          .split(",")
          .map((x) => x.trim().toUpperCase()),
      ),
    ];
    check(
      skus.every((id) => db.inventory.some((x) => x.id === id)),
      "Enter inventory IDs separated by commas.",
    );
    check(
      sites.filter((s) => !s.stopped).length < 40 &&
        !sites.some(
          (s) =>
            !s.stopped &&
            s.place.toLowerCase() === place.toLowerCase() &&
            s.lat === lat &&
            s.lon === lon,
        ),
      "Duplicate site or 40 active watches.",
    );
    sites.unshift({
      id: randomUUID(),
      place,
      lat,
      lon,
      skus,
      ...stamp(user),
      feeds: {},
      signals: [],
    });
    return "Monitoring " + place;
  }
  const site = sites.find((s) => s.id === c.id && !s.stopped);
  check(site, "Watch no longer active.");
  if (c.type === "stopWatch") {
    site.stopped = stamp(user);
    return "Stopped monitoring " + site.place;
  }
  const event = site.signals.find((e) => e.id === v.signal);
  check(
    event && !event.review && ["Acknowledged", "Dismissed"].includes(v.status),
    "Choose an unreviewed signal.",
  );
  event.review = {
    ...stamp(user),
    status: v.status,
    notes: text(v.notes, 400),
  };
  return site.place + " · " + event.kind + " " + v.status;
}

async function json(url, headers, send) {
  const response = await send(url, {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error("HTTP " + response.status);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 2000000) throw Error("Oversized response");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
const topics =
  '(shipping OR strike OR shutdown OR blockade OR sanctions OR embargo OR conflict OR tariffs OR "export controls" OR "port closure" OR "border closure" OR "supply chain")';
async function news(site, now, env, send) {
  const paid = !!env.NEWS_API_KEY;
  const url = new URL(
    paid
      ? "https://newsapi.org/v2/everything"
      : "https://api.gdeltproject.org/api/v2/doc/doc",
  );
  const query = '"' + site.place + '" ' + (paid ? "AND " : "") + topics;
  url.search = new URLSearchParams(
    paid
      ? {
          q: query,
          from: new Date(now - 24 * hour).toISOString(),
          sortBy: "publishedAt",
          pageSize: 50,
        }
      : {
          query,
          format: "json",
          mode: "artlist",
          sort: "datedesc",
          timespan: "24h",
          maxrecords: 50,
        },
  );
  const data = await json(
    url,
    paid ? { "X-Api-Key": env.NEWS_API_KEY } : {},
    send,
  );
  if (!Array.isArray(data.articles)) throw Error();
  const events = [];
  for (const a of data.articles.slice(0, 50)) {
    if (typeof a.title !== "string" || !a.title.trim() || !URL.canParse(a.url))
      continue;
    const link = new URL(a.url);
    if (
      !["http:", "https:"].includes(link.protocol) ||
      link.username ||
      link.password ||
      link.href.length > 1500
    )
      continue;
    link.hash = "";
    for (const k of [...link.searchParams.keys()])
      if (/^utm_|^fbclid$/i.test(k)) link.searchParams.delete(k);
    const time = Date.parse(
      paid
        ? a.publishedAt
        : String(a.seendate).replace(
            /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/,
            "$1-$2-$3T$4:$5:$6Z",
          ),
    );
    if (
      !Number.isFinite(time) ||
      time < now - 24 * hour ||
      time > now + minute * 5
    )
      continue;
    const geopolitical =
      /\b(sanctions?|embargo|blockade|conflict|war|tariffs?|invasion|military|export controls?|border closure|missile|ceasefire)\b/i.test(
        a.title,
      );
    if (
      !geopolitical &&
      !/\b(shipping|strike|shutdown|shortage|disruption|closure|supply chain|freight|port|logistics|factory|cargo|transport|railway)\b/i.test(
        a.title,
      )
    )
      continue;
    events.push({
      key: link.href,
      kind: geopolitical ? "Geopolitical" : "News",
      title: a.title.trim().slice(0, 240),
      url: link.href,
      at: time,
      until: time + 24 * hour,
    });
  }
  return events;
}
async function announcements(site, now, env, send) {
  const url = new URL("https://www.gov.uk/api/search.json");
  url.search = new URLSearchParams({
    q: site.place,
    fields: "title,link,public_timestamp",
    order: "-public_timestamp",
    count: 50,
  });
  for (const kind of ["press_release", "news_story"])
    url.searchParams.append("filter_content_store_document_type", kind);
  const data = await json(url, {}, send);
  if (!Array.isArray(data.results)) throw Error();
  const events = [];
  for (const row of data.results.slice(0, 50)) {
    const at = Date.parse(row.public_timestamp);
    if (
      !Number.isFinite(at) ||
      at > now ||
      at < now - 168 * hour ||
      typeof row.title !== "string" ||
      !/^\/government\/news\/[a-z0-9-]+$/.test(row.link)
    )
      continue;
    if (
      !row.title.toLowerCase().includes(site.place.toLowerCase()) ||
      !/\b(sanctions?|export|trade|suppl(y|ies)|imports?|border|conflict|ceasefire|attack|shipping|ports?|logistics|war|security|military|defence|tariffs?|blockade|embargo|aid|aviation|transport)\b/i.test(
        row.title,
      )
    )
      continue;
    const link = "https://www.gov.uk" + row.link;
    events.push({
      key: "gov:" + link,
      kind: "Geopolitical",
      url: link,
      title: row.title.slice(0, 240),
      at,
      until: at + 168 * hour,
    });
  }
  return events;
}
async function weather(site, now, env, send) {
  const key = env.OPEN_METEO_API_KEY;
  if (!key && env.RISK_WEATHER_MODE !== "noncommercial")
    throw Error("Weather setup required");
  const url = new URL(
    "https://" + (key ? "customer-api" : "api") + ".open-meteo.com/v1/forecast",
  );
  url.search = new URLSearchParams({
    latitude: site.lat,
    longitude: site.lon,
    daily: "precipitation_sum,wind_gusts_10m_max",
    forecast_days: 7,
    ...(key ? { apikey: key } : {}),
  });
  const { daily } = await json(url, {}, send);
  if (!Array.isArray(daily?.time) || daily.time.length !== 7) throw Error();
  const events = [];
  for (const [i, date] of daily.time.entries()) {
    const at = Date.parse(date + "T00:00:00Z"),
      rain = daily.precipitation_sum[i],
      wind = daily.wind_gusts_10m_max[i];
    if (
      ![at, rain, wind].every(Number.isFinite) ||
      at < now - 24 * hour ||
      at > now + 7 * 24 * hour
    )
      throw Error();
    if (rain >= 50 || wind >= 80)
      events.push({
        key: "weather-" + date,
        kind: "Weather",
        title:
          date +
          " UTC · " +
          rain +
          " mm precipitation · " +
          wind +
          " km/h gusts",
        at,
        until: at + 24 * hour,
      });
  }
  return events;
}
export async function fetchSignals(
  site,
  now = Date.now(),
  env = process.env,
  send = fetch,
) {
  return Promise.all(
    [
      ["news", env.NEWS_API_KEY ? "NewsAPI" : "GDELT", news],
      ["weather", "Open-Meteo", weather],
      ["government", "GOV.UK", announcements],
    ].map(async ([feed, provider, fn]) => {
      try {
        return { feed, provider, events: await fn(site, now, env, send) };
      } catch (e) {
        return {
          feed,
          provider,
          error: /^(HTTP \d{3}|Weather setup required)$/.test(e.message)
            ? e.message
            : "Refresh failed",
        };
      }
    }),
  );
}
export function mergeSignals(site, updates, now = Date.now()) {
  let added = 0;
  for (const { feed, provider, events, error } of updates) {
    const prior = site.feeds[feed];
    site.feeds[feed] = {
      provider,
      attempt: now,
      success: error ? prior?.success : now,
      error,
    };
    if (error) continue;
    if (feed === "weather")
      for (const e of site.signals.filter((e) => e.feed === feed))
        if (!events.some((n) => n.key === e.key)) e.withdrawn = true;
    for (const e of events) {
      const old = site.signals.find((o) => o.key === e.key && !o.withdrawn);
      if (old) {
        if (feed === "weather") {
          old.title = e.title;
          old.withdrawn = false;
        }
        continue;
      }
      site.signals.unshift({
        ...e,
        id: randomUUID(),
        provider,
        feed,
        created: now,
      });
      added++;
    }
  }
  site.signals = site.signals
    .filter((e) => e.until > now - 7 * 24 * hour)
    .sort((a, b) => b.created - a.created)
    .slice(0, 500);
  site.checked = now;
  return added;
}
export function feedState(site, feed, now = Date.now()) {
  const f = site.feeds[feed];
  if (!f) return "Pending";
  if (f.error) return f.error;
  return now - f.success > 45 * minute ? "Stale" : "Current";
}
export function activeSignals(site, now = Date.now()) {
  return site.stopped
    ? []
    : site.signals.filter(
        (e) =>
          !e.withdrawn &&
          e.until > now &&
          e.review?.status !== "Dismissed" &&
          feedState(site, e.feed, now) === "Current",
      );
}
// Estimate the impact of a receipt delay from observed completion dates.
export function forecasts(db, today = day(), now = Date.now()) {
  const result = new Map(),
    plan = db.sync?.plan;
  const since = shift(today, -364);
  const scenarios = new Map();
  function scenario(delay) {
    if (!scenarios.has(delay))
      scenarios.set(delay, plan ? calculate(plan, { delay }).materials : []);
    return scenarios.get(delay);
  }
  const base = scenario(0),
    delayed = scenario(1);
  const receipts = new Map();
  for (const r of db.receipts)
    if (!receipts.has(r.po) || receipts.get(r.po) < r.date)
      receipts.set(r.po, r.date);
  const history = new Map();
  for (const o of db.orders.filter(committed)) {
    if (
      o.status !== "Received" ||
      !o.due ||
      o.due < since ||
      o.due > today ||
      !receipts.has(o.id) ||
      receipts.get(o.id) > today
    )
      continue;
    for (const id of new Set(o.lines.map((l) => l.sku).filter(Boolean))) {
      const h = history.get(id) || {
        sample: 0,
        late: 0,
        weeks: [0, 0, 0, 0, 0],
      };
      h.sample++;
      const weeks = Math.max(
        0,
        Math.min(
          4,
          Math.ceil(
            (Date.parse(receipts.get(o.id)) - Date.parse(o.due)) / 604800000,
          ),
        ),
      );
      if (weeks) h.late++;
      h.weeks[weeks]++;
      history.set(id, h);
    }
  }
  for (const x of db.inventory) {
    const sites = (db.watches || []).filter(
      (s) => !s.stopped && s.skus.includes(x.id),
    );
    const events = sites.flatMap((s) => activeSignals(s, now));
    const { sample = 0, late = 0 } = history.get(x.id) || {};
    const i = base.findIndex((m) => m.id === x.id);
    const deficit = (m) => Math.max(0, ...m.buckets.map((b) => -b.baseline));
    const normal = i < 0 ? null : deficit(base[i]),
      shock = i < 0 ? null : deficit(delayed[i]);
    const increment = shock == null ? null : shock - normal;
    const rate = sample >= 5 ? (late + 1) / (sample + 2) : null;
    // Give one observation each to on-time and one-week delay as a smoothing prior.
    const weighted =
      i < 0 || rate == null
        ? null
        : history
            .get(x.id)
            .weeks.reduce(
              (sum, n, delay) =>
                n ? sum + n * (deficit(scenario(delay)[i]) - normal) : sum,
              increment,
            ) /
          (sample + 2);
    const predictive = rate >= 0.4 && weighted > 0;
    const elevated = events.length > 0 || predictive;
    result.set(x.id, {
      sample,
      late,
      rate: rate == null ? null : Math.round(rate * 100),
      normal,
      shock,
      increment,
      weighted: weighted == null ? null : Math.round(weighted * 10) / 10,
      predictive,
      first:
        i < 0 ? null : delayed[i].buckets.find((b) => b.baseline < 0)?.date,
      elevated,
      alerts: events.filter((e) => !e.review).length,
      kinds: [...new Set(events.map((e) => e.kind))],
      sites: sites.length,
      degraded: sites.some((s) =>
        ["news", "weather", "government"].some(
          (k) => feedState(s, k, now) !== "Current",
        ),
      ),
    });
  }
  return result;
}
