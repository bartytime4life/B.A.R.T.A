import assert from "node:assert/strict";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { address, guess, joined, printed } from "../carriers.mjs";
import { place } from "../snapshot.mjs";
import { createStore } from "../store.mjs";
import { makeSite } from "./site.mjs";

const password = "correct horse battery";
const today = new Date().toLocaleDateString("en-CA", {
  timeZone: "America/Chicago",
});
const to = {
  company: "Corner Bike Shop",
  contact: "",
  phone: "785 555 0100",
  address1: "12 Main St",
  address2: 'Dock "B"',
  city: "Topeka",
  state: "ks",
  postal: "02134",
};
function launch(t) {
  const site = makeSite();
  const store = createStore(place(site.env));
  t.after(() => {
    store.close();
    site.remove();
  });
  store.first({ name: "Ada", login: "ada", password });
  const enter = (login) => store.who(store.signIn({ login, password }));
  const admin = enter("ada");
  const act = (what, v, user = admin) => store.act(user, what, v);
  let n = 0;
  const pack = (more = {}) =>
    act("shipment", {
      key: "carrier-key-" + ++n,
      sale: JSON.stringify(["CUS-0001", "PO 7781"]),
      ship_to: "12 Main St, Topeka, KS 66603",
      sent: false,
      lines: [{ demand_signal: "DS-0002", qty: 1 }],
      ...more,
    }).id;
  const folder = (c) => join(site.root, "shipping", c);
  return {
    site,
    act,
    pack,
    enter,
    admin,
    folder,
    file: (c, name) => readFileSync(join(folder(c), name), "latin1"),
    // Adds rows the way the carrier's program does, then lets the app look.
    label(c, ...rows) {
      appendFileSync(
        join(folder(c), "Shipped.csv"),
        rows.map((r) => r.join(",") + "\r\n").join(""),
      );
      act(
        "carriers",
        Object.fromEntries(
          store.state(admin).carriers.map((x) => [x.id, x.on]),
        ),
      );
    },
    shipping: () => store.state(admin).shipping,
    one: (id) => store.state(admin).shipping.shipments.find((s) => s.id === id),
  };
}

test("nothing changes until an admin turns a carrier on", (t) => {
  const { act, pack, enter, folder, shipping } = launch(t);
  const id = pack();
  assert.deepEqual(shipping().carriers, []);
  assert.ok(!existsSync(folder("ups")));
  assert.throws(() => act("label", { id, carrier: "ups", ...to }), /Turn that/);
  assert.throws(() => act("label", { id, carrier: "toString" }), /Turn that/);
  act("person", { name: "S", login: "sh", role: "Shipper", password });
  act("person", { name: "R", login: "re", role: "Receiver", password });
  const on = { ups: true, fedex: false };
  assert.throws(() => act("carriers", on, enter("sh")), /Admin/);
  act("carriers", on);
  assert.ok(!existsSync(folder("fedex")));
  assert.throws(
    () => act("label", { id, carrier: "ups", ...to }, enter("re")),
    /Shipper/,
  );
  act("label", { id, carrier: "ups", ...to }, enter("sh"));
});

test("a packed shipment goes to WorldShip and its tracking number comes back", (t) => {
  const { site, act, pack, file, label, one } = launch(t);
  act("carriers", { ups: true, fedex: true });
  assert.match(file("ups", "schema.ini"), /Col9=PostalCode Text/);
  const id = pack();
  act("label", { id, carrier: "ups", ...to });
  assert.equal(
    file("ups", "ToShip.csv").split("\r\n")[1],
    '"SH-0001","Corner Bike Shop","","785 555 0100","12 Main St","Dock ""B""","Topeka","KS","02134","US","PO 7781"',
  );
  assert.equal(file("fedex", "ToShip.csv").split("\r\n").length, 2);

  // Two packages, then one label is voided.
  label(
    "ups",
    [id, "1ZAAA111", "N"],
    [id, '"1ZBBB222"', "N"],
    ["X", "1ZC", "N"],
  );
  assert.equal(one(id).tracking, "1ZAAA111, 1ZBBB222");
  assert.equal(one(id).carrier, "UPS");
  assert.equal(one(id).status, "packed");
  label("ups", [id, "1ZAAA111", "Y"]);
  assert.equal(one(id).tracking, "1ZBBB222");
  const shared = site.published().rows.findLast((r) => r.id === id);
  assert.equal(shared.record.tracking, "1ZBBB222");
  assert.ok(!("label" in shared.record) && !("address" in shared.record));

  act("send", { id, date: today, carrier: "UPS", tracking: "1ZBBB222" });
  assert.equal(file("ups", "ToShip.csv").split("\r\n").length, 2);
});

test("a typed number wins, and a late label still arrives", (t) => {
  const { act, pack, file, label, one } = launch(t);
  act("carriers", { ups: false, fedex: true });
  const [typed, late, dropped] = [pack(), pack(), pack()];
  for (const id of [typed, late, dropped])
    act("label", { id, carrier: "fedex", ...to });
  act("send", { id: typed, date: today, carrier: "FedEx", tracking: "777" });
  act("send", { id: late, date: today, carrier: "FedEx", tracking: "" });
  act("unship", { id: dropped, reason: "Not needed" });
  // Left without a number, so it can still be looked up.
  assert.match(file("fedex", "ToShip.csv"), new RegExp(late));
  assert.doesNotMatch(file("fedex", "ToShip.csv"), new RegExp(dropped));
  label(
    "fedex",
    [typed, "794600000001", ""],
    [late, "794600000002", ""],
    [dropped, "794600000003", ""],
  );
  assert.equal(one(typed).tracking, "777");
  assert.equal(one(late).tracking, "794600000002");
  assert.equal(one(dropped).tracking, null);
  assert.doesNotMatch(file("fedex", "ToShip.csv"), new RegExp(late));

  // A form opened before the label was printed doesn't blank the number.
  const open = pack();
  act("label", { id: open, carrier: "fedex", ...to });
  label("fedex", [open, "794600000004", ""]);
  act("send", { id: open, date: today, carrier: "FedEx", tracking: "" });
  assert.equal(one(open).tracking, "794600000004");
});

test("numbers from before a restored backup are not used", (t) => {
  const { act, pack, label, one } = launch(t);
  act("carriers", { ups: true, fedex: false });
  label("ups", ["SH-0001", "1ZOLD999", "N"]);
  const id = pack();
  act("label", { id, carrier: "ups", ...to });
  assert.equal(one(id).tracking, null);
  label("ups", [id, "1ZNEW999", "N"]);
  assert.equal(one(id).tracking, "1ZNEW999");
});

test("a shipment can be taken back, and turning a carrier off clears addresses", (t) => {
  const { act, pack, file, one, shipping } = launch(t);
  act("carriers", { ups: true, fedex: false });
  const [a, b] = [pack(), pack()];
  for (const id of [a, b]) act("label", { id, carrier: "ups", ...to });
  act("label", { id: a, carrier: null });
  assert.equal(one(a).label, undefined);
  assert.doesNotMatch(file("ups", "ToShip.csv"), new RegExp(a));
  act("carriers", { ups: false, fedex: false });
  assert.doesNotMatch(file("ups", "ToShip.csv"), /Topeka/);
  assert.deepEqual(shipping().carriers, []);
});

test("a damaged file is reported and never blocks shipping", (t) => {
  const { act, pack, folder, shipping, one } = launch(t);
  act("carriers", { ups: true, fedex: false });
  const file = join(folder("ups"), "Shipped.csv");
  writeFileSync(file, "Number,Other\r\n1,2\r\n");
  const id = pack({ sent: true, date: today });
  assert.equal(one(id).status, "shipped");
  assert.match(shipping().carriers[0].problem, /ShipmentID/);
  rmSync(file);
  pack();
  assert.equal(shipping().carriers[0].problem, null);
  assert.match(readFileSync(file, "utf8"), /ShipmentID/);
});

test("addresses are split when they can be, and checked", () => {
  const read = (ship_to) => guess({ ship_to, name: "Corner Shop" });
  assert.deepEqual(read("12 Main St, Topeka, KS 66603"), {
    company: "Corner Shop",
    contact: "",
    phone: "",
    address1: "12 Main St",
    address2: "",
    city: "Topeka",
    state: "KS",
    postal: "66603",
  });
  const long = read(
    "Prairie Co\n1 Elm Rd\nSuite 4\nSt. Louis, mo 63101-0001\nUSA",
  );
  assert.deepEqual(
    [long.company, long.address1, long.address2, long.city, long.state],
    ["Prairie Co", "1 Elm Rd", "Suite 4", "St. Louis", "MO"],
  );
  assert.equal(read("somewhere in Topeka").address1, "");
  assert.equal(address(to).state, "KS");
  for (const [change, reason] of [
    [{ company: " " }, /Enter the name/],
    [{ address1: "x".repeat(36) }, /35/],
    [{ city: "東京" }, /Western/],
    [{ state: "K1" }, /two letters/],
    [{ postal: "K1A 0B1" }, /ZIP/],
  ])
    assert.throws(() => address({ ...to, ...change }), reason);
});

test("reads files with other columns, quotes and a byte order mark", () => {
  const found = printed(
    '\xEF\xBB\xBFWeight,trackingnumber,"ShipmentID",Voided\n"1,5",1Z0000001,sh-0001,\n2,bad number,SH-0002,N\n1,1Z0000001,SH-0001,Y\n',
  );
  assert.deepEqual([...found], [["SH-0001", new Map([["1Z0000001", false]])]]);
  assert.equal(joined([]), null);
  assert.ok(joined(Array(9).fill("1Z999AA10123456784")).length <= 100);
});

test("carrier handoff checks the current sale and a shipper can always withdraw it", (t) => {
  const { site, act, pack, file, label, one } = launch(t);
  act("carriers", { ups: true, fedex: true });
  const id = pack();
  const request = () => act("label", { id, carrier: "ups", ...to });
  const change = (qty) => site.add("demand_signal", "DS-0002", (r) => (r.qty = qty));
  change(0);
  assert.throws(request, { status: 409 });
  assert.doesNotMatch(file("ups", "ToShip.csv"), /SH-0001/);
  change(1);
  request();
  label("ups", [id, "1ZTEST123", "N"]);
  change(0);
  assert.throws(request, { status: 409 });
  assert.throws(() => act("send", { id, date: today }), { status: 409 });
  assert.equal(one(id).status, "packed");
  assert.equal(one(id).tracking, "1ZTEST123");
  act("label", { id, carrier: null });
  assert.doesNotMatch(file("ups", "ToShip.csv"), /SH-0001/);
});

test("a typed tracking number at packing survives carrier imports and voids", (t) => {
  const { act, pack, label, one } = launch(t);
  act("carriers", { ups: false, fedex: true });
  const id = pack({ carrier: "FedEx", tracking: "MANUAL123" });
  act("label", { id, carrier: "fedex", ...to });
  label("fedex", [id, "794600000001", ""]);
  assert.equal(one(id).tracking, "MANUAL123");
  label("fedex", [id, "794600000001", "Y"]);
  assert.equal(one(id).tracking, "MANUAL123");
});

test("a pickup form cannot restore a label voided or replaced during pickup", (t) => {
  const { act, pack, label, one, folder } = launch(t);
  act("carriers", { ups: true, fedex: false });
  const id = pack();
  act("label", { id, carrier: "ups", ...to });
  label("ups", [id, "1ZOLD123", "N"]);
  const send = (tracking) =>
    act("send", { id, date: today, carrier: "UPS", tracking, previousTracking: tracking });
  appendFileSync(join(folder("ups"), "Shipped.csv"), id + ",1ZOLD123,Y\r\n");
  assert.throws(() => send("1ZOLD123"), { status: 409 });
  assert.equal(one(id).tracking, null);
  label("ups", [id, "1ZNEW123", "N"]);
  assert.throws(() => send("1ZOLD123"), { status: 409 });
  assert.equal(one(id).status, "packed");
  send("1ZNEW123");
  assert.equal(one(id).tracking, "1ZNEW123");
  assert.equal(one(id).status, "shipped");
});

test("withdrawing an imported UPS label doesn't carry its number to FedEx", (t) => {
  const { site, act, pack, label, one } = launch(t);
  act("carriers", { ups: true, fedex: true });
  const id = pack();
  act("label", { id, carrier: "ups", ...to });
  label("ups", [id, "1ZTEST123", "N"]);
  act("label", { id, carrier: null });
  assert.equal(one(id).tracking, null);
  assert.equal(site.published().rows.at(-1).record.tracking, null);
  act("label", { id, carrier: "fedex", ...to });
  label("fedex", [id, "794600000002", ""]);
  assert.throws(
    () => act("send", { id, date: today, carrier: "UPS", previousCarrier: "UPS" }),
    { status: 409 },
  );
  assert.equal(one(id).tracking, "794600000002");
  assert.equal(one(id).status, "packed");
});

test("vendor labels and pickup still work when the sales file is refused", (t) => {
  const { site, act, one } = launch(t);
  act("carriers", { ups: false, fedex: true });
  const { id: arrival } = act("arrival", {
    key: "carrier-arrival", order: "PO-1001", date: today,
    lines: [{ po_line: 1, qty: 1 }],
  });
  site.add("demand_signal", "DS-0002", (r) => (r.qty = -1));
  const { id } = act("vendorReturn", {
    key: "carrier-return", arrival, sent: false,
    ship_to: "1 Rim Road", lines: [{ line: 1, qty: 1 }],
  });
  act("label", { id, carrier: "fedex", ...to });
  act("send", { id, date: today, carrier: "FedEx", tracking: "794600000003" });
  assert.equal(one(id).status, "shipped");
});

test("changing carriers at pickup requires withdrawing the active label first", (t) => {
  const { site, act, pack, label, one } = launch(t);
  act("carriers", { ups: true, fedex: true });
  const id = pack();
  act("label", { id, carrier: "ups", ...to });
  label("ups", [id, "1ZTEST123", "N"]);
  const before = site.published().rows;
  const pickup = (tracking) =>
    act("send", {
      id, date: today, carrier: "FedEx", tracking,
      previousCarrier: "UPS", previousTracking: "1ZTEST123",
    });
  assert.throws(() => pickup(""), { status: 409, message: /withdraw/i });
  assert.throws(() => pickup("794600000002"), { status: 409 });
  assert.throws(() => act("label", { id, carrier: "fedex", ...to }), { status: 409 });
  assert.deepEqual(site.published().rows, before);
  assert.equal(one(id).status, "packed");
  assert.equal(one(id).tracking, "1ZTEST123");

  // Disabling a carrier must still leave a way to withdraw its label.
  act("carriers", { ups: false, fedex: true });
  assert.throws(() => pickup(""), { status: 409 });
  act("label", { id, carrier: null });
  act("send", { id, date: today, carrier: "FedEx", tracking: "794600000002" });
  const sent = site.published().rows.at(-1).record;
  assert.deepEqual([sent.status, sent.carrier, sent.tracking], [
    "shipped", "FedEx", "794600000002",
  ]);
});

test("a pickup without a carrier field keeps the label's carrier and tracking together", (t) => {
  const { act, pack, label, one } = launch(t);
  act("carriers", { ups: true, fedex: false });
  const id = pack();
  act("label", { id, carrier: "ups", ...to });
  label("ups", [id, "1ZKEEP123", "N"]);
  act("send", { id, date: today });
  assert.equal(one(id).carrier, "UPS");
  assert.equal(one(id).tracking, "1ZKEEP123");
});

test("a changed desk address stops new and edited labels as well as pickup", (t) => {
  const { site, act, pack, file, one } = launch(t);
  act("carriers", { ups: true, fedex: true });
  const first = pack();
  const second = pack();
  act("label", { id: first, carrier: "ups", ...to });
  const original = file("ups", "ToShip.csv");
  const before = site.published().rows;
  site.add("demand_signal", "DS-0002", (r) => (r.ship_to = "2 New Lane"));
  const changed = { status: 409, message: /address.*repack/i };
  assert.throws(
    () => act("label", { id: first, carrier: "ups", ...to, address2: "Dock 3" }),
    changed,
  );
  assert.throws(() => act("label", { id: second, carrier: "fedex", ...to }), changed);
  assert.throws(() => act("send", { id: first, date: today }), changed);
  assert.equal(file("ups", "ToShip.csv"), original);
  assert.doesNotMatch(file("fedex", "ToShip.csv"), /SH-0002/);
  assert.equal(one(second).label, undefined);
  assert.equal(one(first).status, "packed");
  assert.deepEqual(site.published().rows, before);
  act("label", { id: first, carrier: null });
  assert.doesNotMatch(file("ups", "ToShip.csv"), /SH-0001/);
});
