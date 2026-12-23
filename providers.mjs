import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { day } from "./model.mjs";
import { shift } from "./desk/planning.mjs";

export function nativeSites(env) {
  return [
    ["QuickBooks", "QBO", env.QBO_REALM],
    ["Xero", "XERO", env.XERO_TENANT],
  ].flatMap(([name, prefix, tenant]) => {
    if (
      !tenant ||
      !env[prefix + "_ACCOUNTS"] ||
      !env[prefix + "_CURRENCY"] ||
      !(
        env[prefix + "_TOKEN"] ||
        env[prefix + "_TOKEN_FILE"] ||
        (env[prefix + "_OAUTH_FILE"] &&
          env[prefix + "_CLIENT_ID"] &&
          env[prefix + "_CLIENT_SECRET"])
      )
    )
      return [];
    const mode =
      prefix === "QBO" && env.QBO_PRODUCTION !== "true" ? "sandbox" : "live";
    return [[name, mode + "-" + tenant]];
  });
}

export function nativeRequest(site, entry, env) {
  const qbo = site.name === "QuickBooks",
    prefix = qbo ? "QBO" : "XERO";
  const { journal: j, key, currency } = entry;
  if (env[prefix + "_CURRENCY"] !== currency)
    throw Error("Base currency mismatch");
  const map = JSON.parse(env[prefix + "_ACCOUNTS"]);
  const lines = j.lines
    .filter((l) => l.value !== 0)
    .map((l) => {
      const account = map[l.account];
      if (typeof account !== "string" || !account.trim())
        throw Error("Missing account mapping");
      return { ...l, account };
    });
  const requestId = createHash("sha256")
    .update(site.id + ":" + key)
    .digest("hex")
    .slice(0, 40);
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  const note = [key, j.kind, j.po, j.source, j.supplier, j.reference]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 500);
  let url, body;
  if (qbo) {
    if (!/^\d+$/.test(env.QBO_REALM)) throw Error("Invalid company");
    const host =
      env.QBO_PRODUCTION === "true"
        ? "quickbooks.api.intuit.com"
        : "sandbox-quickbooks.api.intuit.com";
    url =
      "https://" +
      host +
      "/v3/company/" +
      env.QBO_REALM +
      "/journalentry?requestid=" +
      requestId;
    const vendors = JSON.parse(env.QBO_VENDORS || "{}");
    body = {
      TxnDate: j.date,
      PrivateNote: note,
      Line: lines.map((l) => {
        const detail = {
          PostingType: l.value > 0 ? "Debit" : "Credit",
          AccountRef: { value: l.account },
        };
        if (l.name === "payable" && env.QBO_VENDORS) {
          const id = vendors[j.supplier];
          if (typeof id !== "string" || !id) throw Error("Missing vendor");
          detail.Entity = { Type: "Vendor", EntityRef: { value: id } };
        }
        return {
          Amount: Math.abs(l.value) / 100,
          Description: note,
          DetailType: "JournalEntryLineDetail",
          JournalEntryLineDetail: detail,
        };
      }),
    };
  } else {
    url = "https://api.xero.com/api.xro/2.0/ManualJournals";
    headers["xero-tenant-id"] = env.XERO_TENANT;
    headers["Idempotency-Key"] = requestId;
    body = {
      ManualJournals: [
        {
          Date: j.date,
          Narration: note,
          Status: "DRAFT",
          LineAmountTypes: "NoTax",
          JournalLines: lines.map((l) => ({
            LineAmount: l.value / 100,
            AccountCode: l.account,
            Description: note,
            TaxType: "NONE",
          })),
        },
      ],
    };
  }
  return { url, headers, body, prefix, empty: !lines.length };
}

async function accessToken(prefix, env, send) {
  const path = env[prefix + "_OAUTH_FILE"];
  if (path) {
    const saved = JSON.parse(readFileSync(path, "utf8"));
    if (saved.access_token && saved.expires_at > Date.now() + 60000)
      return saved.access_token;
    if (!saved.refresh_token)
      throw Error("Authorize the accounting application first.");
    const endpoint =
      prefix === "QBO"
        ? "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer"
        : "https://identity.xero.com/connect/token";
    const client =
      env[prefix + "_CLIENT_ID"] + ":" + env[prefix + "_CLIENT_SECRET"];
    const result = await send(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: "Basic " + Buffer.from(client).toString("base64"),
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: saved.refresh_token,
      }),
    });
    if (!result.ok) throw Error("Refresh failed");
    const next = await result.json();
    if (!next.access_token || !(next.expires_in > 0))
      throw Error("Refresh failed");
    const data = {
      access_token: next.access_token,
      refresh_token: next.refresh_token || saved.refresh_token,
      expires_at: Date.now() + next.expires_in * 1000,
    };
    const temp = path + "." + process.pid + ".new";
    writeFileSync(temp, JSON.stringify(data), {
      flag: "wx",
      mode: 0o600,
      flush: true,
    });
    renameSync(temp, path);
    return data.access_token;
  }
  const file = env[prefix + "_TOKEN_FILE"];
  return file ? readFileSync(file, "utf8").trim() : env[prefix + "_TOKEN"];
}
export async function sendNative(site, entry, env, send) {
  const { url, headers, body, prefix, empty } = nativeRequest(site, entry, env);
  if (empty) return "zero-value";
  const token = await accessToken(prefix, env, send);
  if (!token) throw Error("Missing access token");
  headers.Authorization = "Bearer " + token;
  const response = await send(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("Provider did not confirm");
  const result = await response.json();
  const row = result.ManualJournals?.[0];
  const id = prefix === "QBO" ? result.JournalEntry?.Id : row?.ManualJournalID;
  if (!id || result.Fault || row?.HasErrors || row?.ValidationErrors?.length)
    throw Error("Unconfirmed journal");
  return String(id);
}

export async function fetchRates(send = fetch) {
  const response = await send(
    "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml",
    { redirect: "error", signal: AbortSignal.timeout(15000) },
  );
  if (!response.ok) throw Error("Rate service unavailable");
  const xml = await response.text();
  const date = xml.match(/\btime=['"](\d{4}-\d\d-\d\d)['"]/)?.[1];
  if (!date || date > day() || date < day(-7) || shift(date, 0) !== date)
    throw Error("Stale or invalid rates");
  const quotes = { EUR: 1 };
  for (const [, currency, value] of xml.matchAll(
    /currency=['"]([A-Z]{3})['"]\s+rate=['"](\d+(?:\.\d+)?)['"]/g,
  )) {
    if (quotes[currency] || !(+value > 0)) throw Error("Invalid rate");
    quotes[currency] = Number(value);
  }
  if (!quotes.USD) throw Error("Missing quotes");
  return { date, quotes };
}
export function applyRates(db, { date, quotes }) {
  const codes = db.feed || [];
  const changes = [];
  for (const currency of codes) {
    const rate = Math.round((1e6 * quotes[db.currency]) / quotes[currency]);
    if (!Number.isSafeInteger(rate) || rate < 1 || rate >= 1e12)
      throw Error("Unsupported rate pair");
    if (!db.rates?.some((r) => r.date === date && r.currency === currency))
      changes.push({
        currency,
        date,
        rate,
        source: "ECB reference",
        uid: 0,
        by: "ECB",
        time: new Date().toISOString(),
      });
  }
  (db.rates ??= []).unshift(...changes);
  db.feedStatus = "ECB · " + date;
  return changes.length;
}
