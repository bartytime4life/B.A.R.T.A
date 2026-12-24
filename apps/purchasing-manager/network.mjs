import { day } from "./model.mjs";
import { check, date, text, stamp } from "./compliance.mjs";
import { emptyNetwork, modelNetwork } from "./assets/cascade.mjs";
import { activeSignals } from "./intelligence.mjs";
import { exposure } from "./continuity.mjs";
export const networkActions = [
  "addPlant",
  "plantLink",
  "plantSupply",
  "unlinkPlant",
  "plantLoss",
  "restorePlant",
  "editPlant",
  "archivePlant",
];
function number(value, min, max, whole = true) {
  check(
    ["number", "string"].includes(typeof value) &&
      String(value).trim() &&
      Number.isFinite(+value) &&
      +value >= min &&
      +value <= max &&
      (!whole || Number.isInteger(+value)),
    "Check network measurements.",
  );
  return +value;
}
export function changeNetwork(db, user, c) {
  const report = ["plantLoss", "restorePlant"].includes(c.type);
  check(
    ["Admin", "Buyer"].includes(user.role) ||
      (report && ["Planner", "Quality"].includes(user.role)),
    "Access denied.",
    403,
  );
  const net = (db.network ??= emptyNetwork());
  const { sites, links, bindings, events } = net,
    v = c.data || {},
    who = stamp(user);
  const site = sites.find((s) => s.id === c.id);
  if (c.type === "addPlant" || c.type === "editPlant") {
    const name = text(v.name, 100);
    check(
      !sites.some(
        (s) => s !== site && s.name.toLowerCase() === name.toLowerCase(),
      ),
      "Choose a unique facility name.",
    );
    if (v.watch)
      check(
        db.watches?.some((w) => w.id === v.watch && !w.stopped),
        "Choose an active location watch.",
      );
    const fields = {
      watch: v.watch || null,
      name,
      region: text(v.region, 100),
      lat: number(v.lat, -90, 90, false),
      lon: number(v.lon, -180, 180, false),
      supplier: text(v.supplier, 100),
    };
    if (c.type === "editPlant") {
      check(site, "Choose a facility.");
      check(
        site.supplier === fields.supplier ||
          !bindings.some((b) => b.site === site.id),
        "Remove direct material links before changing supplier.",
      );
      Object.assign(site, fields, { edited: who });
    } else {
      check(sites.length < 500 && !site, "Check facility limit or ID.");
      sites.push({
        ...fields,
        id: "SITE-" + (sites.length + (net.archived?.length || 0) + 1),
        ...who,
      });
    }
    return name + " · Facility saved";
  }
  check(site, "Choose a facility.");
  switch (c.type) {
    case "archivePlant": {
      check(
        !links.some((e) => e.from === site.id || e.to === site.id) &&
          !bindings.some((b) => b.site === site.id) &&
          !events.some((e) => e.site === site.id && !e.closed),
        "Resolve outages and remove links first.",
      );
      (net.archived ??= []).push({ ...site, archived: who });
      sites.splice(sites.indexOf(site), 1);
      return site.name + " · Facility archived";
    }
    case "plantLink": {
      const upstream = sites.find((s) => s.id === v.from);
      check(
        upstream && site !== upstream,
        "Choose a different upstream facility.",
      );
      const existing = links.filter((e) => e.to === site.id);
      const share = number(v.share, 1, 100);
      check(
        !existing.some((e) => e.from === v.from) &&
          existing.reduce((n, e) => n + e.share, share) <= 100,
        "Duplicate input or shares exceed 100%.",
      );
      const seen = new Set([site.id]);
      for (const id of seen)
        for (const e of links) if (e.from === id) seen.add(e.to);
      check(!seen.has(v.from), "Dependency cycle.");
      links.push({
        from: v.from,
        to: site.id,
        share,
        buffer: number(v.buffer, 0, 365),
        ...who,
      });
      return upstream.name + " → " + site.name + " linked";
    }
    case "plantSupply": {
      const r = exposure(db).find((r) => r.id === v.sku);
      check(
        r &&
          (r.primary === site.supplier ||
            r.routes.some((a) => a.supplier === site.supplier)),
        "Use the material's primary supplier or an alternate.",
      );
      check(
        !bindings.some((b) => b.sku === r.id && b.supplier === site.supplier),
        "This supplier already has a facility for this material.",
      );
      bindings.push({
        site: site.id,
        sku: r.id,
        supplier: site.supplier,
        ...who,
      });
      return r.id + " · Mapped to " + site.name;
    }
    case "unlinkPlant": {
      const list = v.from ? links : bindings;
      const pos = list.findIndex((e) =>
        v.from
          ? e.from === v.from && e.to === site.id
          : e.site === site.id && e.sku === v.sku,
      );
      check(pos >= 0, "Link unavailable.");
      const [old] = list.splice(pos, 1);
      (net.removed ??= []).push({ ...who, old });
      return site.name + " · Removed link " + (v.from || v.sku);
    }
    case "plantLoss": {
      check(
        !events.some((e) => e.site === site.id && !e.closed),
        "Resolve the current facility disruption first.",
      );
      check(date(v.due) >= day(), "Set an expected recovery date.");
      events.unshift({
        ...who,
        site: site.id,
        start: day(),
        due: v.due,
        percent: number(v.percent, 1, 100),
        reason: text(v.reason, 500),
      });
      return site.name + " · Outage reported";
    }
    case "restorePlant": {
      const event = events.find((e) => e.site === site.id && !e.closed);
      check(event, "No active outage.");
      event.closed = { ...who, notes: text(v.notes, 500) };
      return site.name + " · Restored";
    }
  }
}
export function networkSummary(db, risks) {
  if (!db.network?.sites.length) return [];
  const active = new Map(
    (db.watches || [])
      .filter((w) => !w.stopped)
      .map((w) => [w.id, activeSignals(w).length]),
  );
  for (const site of db.network.sites)
    site.alerts = active.get(site.watch) || 0;
  const report = modelNetwork(db, risks, day());
  for (const [index, row] of report.rows.entries()) {
    const risk = risks[index];
    const { weeks, options, dependencies, ...summary } = row;
    risk.network = summary;
    for (const option of options) {
      const route = risk.routes.find((a) => a.id === option.id);
      route.upstream = !option.mapped
        ? "Facility not mapped"
        : option.compromised
          ? "Open facility disruption"
          : option.warning
            ? "Verify active location alerts"
            : option.shared.length
              ? "Shared with primary · " + option.shared.join(", ")
              : "No shared sites mapped";
    }
    if (row.warnings.length) risk.signals.push("Upstream location warning");
    if (row.shared.length) risk.signals.push("Shared upstream facility");
    if (row.affected.length) risk.signals.push("Upstream disruption");
    if (row.extra > 0 || row.share === 100 || row.activeRisk)
      risk.risk = "High";
    else if (
      (row.shared.length || row.affected.length || row.warnings.length) &&
      risk.risk === "Low"
    )
      risk.risk = "Watch";
  }
  return report.sites;
}
