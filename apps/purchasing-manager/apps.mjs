// The other apps of this site: where each one opens, and whether the files it
// shares could be read. Each address is a link only. Nothing is sent there.
const known = [
  ["sales", "Sales", 4360],
  ["desk", "Production Demand Desk", 4387],
  ["shipping", "Shipping & Receiving", 4340],
  ["ledger", "Ledger", 8766],
  ["operations", "Operations", 4350],
  ["workflow", "Workflow", 4370],
];
const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

// PURCHASING_SALES_URL and so on. Without one, an app is expected at its usual port on
// this computer. Those addresses mean nothing on another device, so they are
// left out when people connect through PUBLIC_ORIGIN.
export function addresses(env) {
  const found = {};
  for (const [app, , port] of known) {
    const name = "PURCHASING_" + app.toUpperCase() + "_URL",
      value = env[name];
    if (value) {
      if (
        !URL.canParse(value) ||
        new URL(value).origin !== value ||
        !(value.startsWith("https://") || local.test(value))
      )
        throw Error(
          name +
            " must be an HTTPS address, or one on this computer, without a trailing slash",
        );
      found[app] = value;
    } else if (!env.PUBLIC_ORIGIN) found[app] = "http://127.0.0.1:" + port;
  }
  return found;
}

// `feeds` holds what is read from each app that shares files with this one.
export const siblings = (links, feeds) =>
  known.map(([app, name]) => ({
    app,
    name,
    url: links[app] ?? null,
    reads: Object.hasOwn(feeds, app),
    shared: !!feeds[app]?.some((f) => f.shared()),
    error: feeds[app]?.map((f) => f.error()).find(Boolean) ?? null,
  }));
