// Hands packed shipments to UPS WorldShip or FedEx Ship Manager, and reads back the tracking
// numbers. Both programs run on this computer and exchange CSV files, so no carrier account
// details are kept here. docs/carriers.md says how to connect them.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { check } from "./receiving.mjs";

export const carriers = {
  ups: { name: "UPS", program: "UPS WorldShip" },
  fedex: { name: "FedEx", program: "FedEx Ship Manager" },
};

const eol = "\r\n";
const sent = [
  "ShipmentID",
  "Company",
  "Contact",
  "Phone",
  "Address1",
  "Address2",
  "City",
  "State",
  "PostalCode",
  "Country",
  "OrderReference",
];
const received = ["ShipmentID", "TrackingNumber", "Voided"];
// Read by Windows' text driver. Without it, ZIP codes lose their leading zeros.
const schema = Object.entries({ "ToShip.csv": sent, "Shipped.csv": received })
  .flatMap(([file, columns]) => [
    `[${file}]`,
    "ColNameHeader=True",
    "Format=CSVDelimited",
    "CharacterSet=ANSI",
    ...columns.map((c, i) => `Col${i + 1}=${c} Text Width 255`),
    "",
  ])
  .join(eol);
const row = (values) =>
  values.map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",") +
  eol;

// The address split into the fields the carriers ask for, as far as it can be read.
// A person checks it before it is used.
export function guess(shipment) {
  const text = shipment.ship_to
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/\s*\n\s*/g, ", ")
    .replace(/[,\s]+(USA|US|United States)\.?$/i, "")
    .trim();
  const found =
    /^(.+?),\s*([^,\d]+?),?\s+([A-Za-z]{2})\.?,?\s+(\d{5}(?:-\d{4})?)$/.exec(
      text,
    );
  const street = (found?.[1] ?? "").split(/\s*,\s*/).filter(Boolean);
  const company =
    street.length > 1 && !/\d/.test(street[0])
      ? street.shift()
      : (shipment.name ?? "");
  return {
    company,
    contact: "",
    phone: "",
    address1: street[0] ?? "",
    address2: street.slice(1).join(", "),
    city: found?.[2] ?? "",
    state: found?.[3].toUpperCase() ?? "",
    postal: found?.[4] ?? "",
  };
}

// Checks what the shipper entered against what both programs accept.
export function address(entry) {
  const line = (key, name, max, needed) => {
    const v = String(entry[key] ?? "")
      .replace(/\s+/g, " ")
      .trim();
    check(v || !needed, `Enter the ${name}.`);
    check(v.length <= max, `Keep the ${name} to ${max} characters.`);
    check(
      /^[\x20-\x7e\xa0-\xff]*$/.test(v),
      `The ${name} has a character the carrier's program can't read. Use Western letters.`,
    );
    return v;
  };
  const to = {
    company: line("company", "name", 35, true),
    contact: line("contact", "contact", 35),
    phone: line("phone", "phone number", 15),
    address1: line("address1", "street address", 35, true),
    address2: line("address2", "second address line", 35),
    city: line("city", "city", 30, true),
    state: line("state", "state", 2, true).toUpperCase(),
    postal: line("postal", "ZIP code", 10, true),
  };
  check(/^[A-Z]{2}$/.test(to.state), "Use the two letters of the state.");
  check(
    /^\d{5}(-\d{4})?$/.test(to.postal),
    "Enter a US ZIP code. Send packages to other countries from the carrier's program.",
  );
  return to;
}

export function toShip(list) {
  return (
    row(sent) +
    list
      .map(({ id, reference, label: { to } }) =>
        row([
          id,
          to.company,
          to.contact,
          to.phone,
          to.address1,
          to.address2,
          to.city,
          to.state,
          to.postal,
          "US",
          // Letters the driver can't hold would stop the whole file being read.
          (reference ?? "").replace(/[^\x20-\x7e\xa0-\xff]/g, "?").slice(0, 35),
        ]),
      )
      .join("")
  );
}

function parse(text) {
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const cells = rows.at(-1);
    if (quoted && c === '"' && text[i + 1] === '"') {
      cells[cells.length - 1] += c;
      i++;
    } else if (c === '"') quoted = !quoted;
    else if (!quoted && c === ",") cells.push("");
    else if (!quoted && c === "\n") rows.push([""]);
    else if (quoted || c !== "\r") cells[cells.length - 1] += c;
  }
  return rows.map((r) => r.map((c) => c.trim()));
}

// The labels printed, by shipment number. Each tracking number maps to whether it is in use.
export function printed(text) {
  const [head, ...rows] = parse(text.replace(/^(\uFEFF|\xEF\xBB\xBF)/, ""));
  const at = received.map((name) =>
    head.findIndex((c) => c.toLowerCase() === name.toLowerCase()),
  );
  if (at.includes(-1))
    throw Error(`its first line must name the columns ${received.join(", ")}`);
  const found = new Map();
  for (const cells of rows) {
    const [id, tracking, voided] = at.map((i) => cells[i] ?? "");
    if (!id || !/^[\w-]{6,40}$/.test(tracking)) continue;
    const key = id.toUpperCase();
    if (!found.has(key)) found.set(key, new Map());
    // A voided label stays voided, whichever order the rows came in.
    const labels = found.get(key);
    labels.set(
      tracking,
      labels.get(tracking) !== false && !/^(y|yes|true|1)$/i.test(voided),
    );
  }
  return found;
}

// Up to 100 characters, which is what a shipment's tracking number may hold.
export function joined(numbers) {
  let text = "";
  for (const n of numbers) {
    const next = text ? text + ", " + n : n;
    if (next.length > 100) break;
    text = next;
  }
  return text || null;
}

// One carrier's folder. The program reads ToShip.csv and adds a row to Shipped.csv for each label.
export function createExchange(folder) {
  const out = join(folder, "ToShip.csv");
  const back = join(folder, "Shipped.csv");
  let seen = null;
  const mark = () => {
    const s = statSync(back, { throwIfNoEntry: false });
    return s ? s.mtimeMs + ":" + s.size : null;
  };
  return {
    folder,
    write(list) {
      mkdirSync(folder, { recursive: true });
      const ini = join(folder, "schema.ini");
      if (!existsSync(ini)) writeFileSync(ini, schema);
      if (!existsSync(back)) writeFileSync(back, row(received), { flag: "wx" });
      const text = toShip(list);
      if (existsSync(out) && readFileSync(out, "latin1") === text) return;
      writeFileSync(out + ".partial", text, "latin1");
      renameSync(out + ".partial", out);
    },
    changed() {
      try {
        return mark() !== seen;
      } catch {
        // Let the exchange report and retry an inaccessible folder.
        return true;
      }
    },
    read() {
      const now = mark();
      const text = readFileSync(back, "latin1");
      // A last line without an ending may still be on its way.
      const whole =
        text.endsWith("\n") || Date.now() - statSync(back).mtimeMs > 5000;
      const found = printed(
        whole ? text : text.slice(0, text.lastIndexOf("\n") + 1),
      );
      return { found, done: () => (seen = whole ? now : null) };
    },
  };
}
