import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { place } from "../snapshot.mjs";
import { createStore } from "../store.mjs";
import { makeSite } from "./site.mjs";

function launch(t) {
  const site = makeSite();
  const location = place(site.env);
  const store = createStore(location);
  t.after(() => {
    store.close();
    site.remove();
  });
  const session = store.first({
    name: "Ada",
    login: "ada",
    password: "correct horse battery",
  });
  const user = store.who(session);
  const act = (kind, data) => store.act(user, kind, data, session);
  const state = () => store.state(user);
  const [sale] = state().shipping.sales;
  let n = 0;
  return {
    site,
    act,
    database: location.database,
    state,
    pack: (ship_to = sale.ship_to, ids = ["DS-0002"]) =>
      act("shipment", {
        key: "address-pack-" + ++n,
        sale: sale.id,
        sent: false,
        ship_to,
        lines: ids.map((demand_signal) => ({ demand_signal, qty: 1 })),
      }).id,
    send: (id) => act("send", { id, date: state().today }),
    address: (value, id = "DS-0002") =>
      site.add("demand_signal", id, (r) => (r.ship_to = value)),
  };
}

const changed = { status: 409, message: /address.*repack/i };

test("a changed address on any packed line holds the entire shipment", (t) => {
  const { site, state, pack, send, address } = launch(t);
  site.add("demand_signal", "DS-0002", (r) => (r.id = "DS-0003"));
  const id = pack(undefined, ["DS-0002", "DS-0003"]);
  for (const destination of ["2 New Lane", null]) {
    address(destination, "DS-0003");
    assert.throws(() => send(id), changed);
    assert.equal(state().shipping.shipments[0].status, "packed");
    assert.equal(site.published().rows.length, 1);
  }
});

test("a dock override survives unrelated edits and stays the only shared address", (t) => {
  const { site, state, pack, send } = launch(t);
  const id = pack("3 Pickup Road");
  site.add("demand_signal", "DS-0002", (r) => (r.qty = 12));
  send(id);
  const { rows } = site.published();
  assert.deepEqual(rows.map((r) => r.record.status), ["packed", "shipped"]);
  for (const { record } of rows) assert.equal(record.ship_to, "3 Pickup Road");
  assert.doesNotMatch(JSON.stringify(rows), /12 Main St|deskAddressHash/);
  assert.doesNotMatch(
    JSON.stringify(state().shipping.shipments),
    /deskAddressHash/,
  );
});

test("a new desk address needs review even if the desk had none at packing", (t) => {
  const { address, pack, send } = launch(t);
  address(null);
  send(pack("3 Pickup Road"));
  const id = pack("4 Pickup Road");
  address("2 New Lane");
  assert.throws(() => send(id), changed);
});

test("older packs require the current sale to confirm the packed address", (t) => {
  const { database, pack, send, address } = launch(t);
  const first = pack();
  const second = pack();
  const override = pack("Old alternate address");
  const db = new DatabaseSync(database);
  try {
    db.exec("UPDATE shipment SET data=json_remove(data, '$.deskAddressHash')");
  } finally {
    db.close();
  }
  send(first);
  assert.throws(() => send(override), changed);
  address("2 New Lane");
  assert.throws(() => send(second), changed);
  address(null);
  assert.throws(() => send(second), changed);
});

test("a refused desk revision cannot authorize pickup using the last good address", (t) => {
  const { site, pack, send } = launch(t);
  const id = pack();
  site.add("demand_signal", "DS-0002", (r) => (r.qty = -1));
  assert.throws(() => send(id), { status: 409 });
  assert.equal(site.published().rows.length, 1);
});

test("a vendor return can leave without usable desk sales", (t) => {
  const { act, state, site, send } = launch(t);
  const { id: arrival } = act("arrival", {
    key: "vendor-arrival",
    order: "PO-1001",
    date: state().today,
    lines: [{ po_line: 1, qty: 2 }],
  });
  const { id } = act("vendorReturn", {
    key: "vendor-pack",
    arrival,
    ship_to: "1 Rim Road",
    sent: false,
    lines: [{ line: 1, qty: 1 }],
  });
  site.add("demand_signal", "DS-0002", (r) => (r.qty = -1));
  send(id);
  assert.equal(state().shipping.shipments[0].status, "shipped");
});
