// The fictional bike shop shown in the guides. Every figure in docs/ comes from these actions,
// run through the desk's own planning code. Nothing here is a real business.
const clock = "2026-11-10T15:20:00Z"; // Tuesday of Week 4. The guides are drawn at this moment.
const weekStart = "2026-10-19";
const horizon = 16;
const weeks = values => Array.from({length: horizon}, (_, i) => values[i] ?? 0);

const config = {
  name: "Smoky Hill Cycles", profile: "manufacture", currency: "USD", horizon, currentWeek: 1,
  weekStart, timeZone: "America/Chicago", observed: 4, threshold: 1.5, rate: 3200, overtimeRate: 4800, budget: 14000000,
  policy: {rule: "orders", supply: "planned"},
  capacity: {Assembly: 2400, "Wheel shop": 2100},
  // Five day shifts for assembly. The wheel shop uses its weekly minutes.
  calendars: [{center: "Assembly", changeover: 5, shifts: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map((name, i) =>
    ({name, day: i + 1, start: "08:00", end: "16:00", overtime: 0}))}],
  products: [
    {name: "City Bike", unit: "bike", stocked: true, strategy: "MTS", approved: false, priority: 20,
      forecast: weeks([18, 20, 22, 24, 26, 30, 42, 48, 24, 18, 18, 20, 22, 26, 28, 30])},
    {name: "Cargo Bike", unit: "bike", stocked: true, strategy: "MTO", approved: false, priority: 10,
      forecast: weeks([4, 4, 5, 6, 6, 8, 10, 10, 6, 4, 4, 5, 6, 6, 8, 8])},
    {name: "Kids Bike", unit: "bike", stocked: true, strategy: "MTS", approved: false, priority: 40,
      forecast: weeks([10, 10, 12, 14, 18, 26, 36, 40, 10, 8, 8, 8, 10, 10, 12, 12])}
  ],
  items: [
    {name: "City Bike", id: "CITY-BIKE", center: "Assembly", lead: 1, minutes: 36, setup: 20, safety: 4,
      parts: {Wheel: 2, "City Frame": 1, "Brake Set": 1, Drivetrain: 1}},
    {name: "Cargo Bike", id: "CARGO-BIKE", center: "Assembly", lead: 1, minutes: 75, setup: 30,
      parts: {Wheel: 2, "Cargo Frame": 1, "Brake Set": 1, Drivetrain: 1, "Cargo Rack": 1}},
    {name: "Kids Bike", id: "KIDS-BIKE", center: "Assembly", lead: 1, minutes: 24, setup: 20,
      parts: {Wheel: 2, "Kids Frame": 1, "Brake Set": 1}},
    {name: "Wheel", id: "WHEEL", center: "Wheel shop", lead: 0, minutes: 11, setup: 15, parts: {Rim: 1, Hub: 1, "Spoke Kit": 1}},
    {name: "Rim", id: "RIM", lead: 2, cost: 1450, safety: 20},
    {name: "Hub", id: "HUB", lead: 3, cost: 1900, safety: 20},
    {name: "Spoke Kit", id: "SPOKE-KIT", lead: 1, cost: 620},
    {name: "City Frame", id: "FRAME-CITY", lead: 4, cost: 9800},
    {name: "Cargo Frame", id: "FRAME-CARGO", lead: 5, cost: 24500},
    {name: "Kids Frame", id: "FRAME-KIDS", lead: 3, cost: 5400},
    {name: "Brake Set", id: "BRAKE-SET", lead: 2, cost: 3600, safety: 10},
    {name: "Drivetrain", id: "DRIVETRAIN", lead: 3, cost: 6200},
    {name: "Cargo Rack", id: "CARGO-RACK", lead: 2, cost: 4800}
  ]
};

const stock = (item, qty) => ({type: "adjust", item, qty, direction: "in", location: "Main", reason: "Opening balance"});
const order = (supplier, item, placed, due, qty, price, more) => ({type: "purchase", supplier, item, placed, due, qty, price, ...more});
const sale = (id, item, week, qty, price, more) => ({type: "sale", source: "Shop", id, item, week, qty, price, ...more});
const fill = (id, qty) => ({type: "fill", source: "Shop", id, qty, location: "Main"});
const receive = (id, qty) => ({type: "receive", id, qty, location: "Main"});

const actions = [
  {type: "location", name: "Showroom"},
  ...[["City Bike", 82], ["Kids Bike", 44], ["Cargo Bike", 14], ["Wheel", 60], ["Rim", 380], ["Hub", 420], ["Spoke Kit", 520],
    ["City Frame", 96], ["Cargo Frame", 30], ["Kids Frame", 150], ["Brake Set", 340], ["Drivetrain", 190], ["Cargo Rack", 30]]
    .map(([item, qty]) => stock(item, qty)),
  ...["Prairie Wheel Supply", "Flint Hills Frames", "Konza Components"].map(name => ({type: "supplier", name})),
  // Frames and rims are ordered every week, close to what sold. Hubs and drivetrains are ordered in bulk.
  order("Flint Hills Frames", "City Frame", 1, 5, 18, 9800), order("Prairie Wheel Supply", "Rim", 1, 3, 60, 1450),
  order("Flint Hills Frames", "City Frame", 2, 6, 24, 9800), order("Prairie Wheel Supply", "Rim", 2, 4, 72, 1450),
  order("Prairie Wheel Supply", "Hub", 2, 5, 240, 1900), order("Konza Components", "Drivetrain", 2, 5, 80, 6200),
  order("Flint Hills Frames", "City Frame", 3, 7, 26, 9800), order("Prairie Wheel Supply", "Rim", 3, 5, 84, 1450),
  order("Flint Hills Frames", "City Frame", 4, 8, 16, 9800), order("Prairie Wheel Supply", "Rim", 4, 6, 48, 1450),
  receive(2, 60),
  sale("1001", "City Bike", 1, 17, 64900), sale("1002", "Kids Bike", 1, 9, 28900), sale("1003", "Cargo Bike", 1, 4, 189000),
  sale("1004", "City Bike", 2, 21, 64900), sale("1005", "Kids Bike", 2, 11, 28900), sale("1006", "Cargo Bike", 2, 3, 189000),
  sale("1007", "City Bike", 3, 23, 64900), sale("1008", "Kids Bike", 3, 13, 28900), sale("1009", "Cargo Bike", 3, 5, 189000),
  fill("1001", 17), fill("1002", 9), fill("1003", 4), fill("1004", 21), fill("1005", 11), fill("1006", 3),
  {type: "build", item: "Wheel", qty: 60, location: "Main"},
  {type: "build", item: "City Bike", qty: 26, location: "Main"},
  {type: "build", item: "Kids Bike", qty: 14, location: "Main"},
  fill("1007", 23), fill("1008", 13), fill("1009", 5),
  sale("1010", "City Bike", 4, 14, 64900), fill("1010", 9),
  sale("1011", "City Bike", 6, 16, 63500, {orderReference: "Riverside Bike Share", shipTo: "Riverside depot"}),
  sale("1012", "Cargo Bike", 7, 6, 185000, {orderReference: "Market Hall couriers"}),
  sale("1013", "Kids Bike", 7, 20, 27900, {orderReference: "School program"}),
  sale("1014", "City Bike", 8, 30, 63500, {orderReference: "Riverside Bike Share", shipTo: "Riverside depot"}),
  sale("1015", "Cargo Bike", 8, 7, 189000), sale("1016", "Cargo Bike", 5, 3, 189000),
  {type: "transfer", item: "City Bike", qty: 4, location: "Main", to: "Showroom"},
  {type: "week", week: 4}
];

module.exports = {id: "smoky-hill", clock, weekStart, config, actions};
