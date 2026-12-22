// Stable IDs go on work records. Steps describe the operating checklist.
const profiles = [
  {
    id: "manufacture", name: "Manufacturing", job: "Production run",
    output: "Stage panels", unit: "panel", resource: "CNC router",
    steps: ["Release drawing", "Cut panels", "Inspect", "Pack"],
    fields: ["Drawing revision", "Material lot"], proof: "Accepted piece count"
  },
  {
    id: "process", name: "Batch processing", job: "Batch",
    output: "Roasted coffee", unit: "gram", resource: "Roaster",
    steps: ["Weigh inputs", "Process", "Check yield", "Release lot"],
    fields: ["Recipe version", "Batch number", "Yield"], proof: "Released weight"
  },
  {
    id: "source", name: "Supply & procurement", job: "Purchase order",
    output: "Lighting cables", unit: "cable", resource: "Receiving bay",
    steps: ["Request quotes", "Select supplier", "Order", "Inspect arrival"],
    fields: ["Supplier SKU", "Lead time"], proof: "Receiving report"
  },
  {
    id: "distribute", name: "Distribution", job: "Dispatch",
    output: "Equipment cases", unit: "case", resource: "Box truck",
    steps: ["Allocate stock", "Pick", "Load", "Deliver"],
    fields: ["Stock location", "Destination", "Carrier"], proof: "Signed delivery"
  },
  {
    id: "service", name: "Field services", job: "Service visit",
    output: "Installed displays", unit: "display", resource: "Installation crew",
    steps: ["Survey site", "Assign crew", "Install", "Test"],
    fields: ["Site", "Access window", "Certification"], proof: "Client sign-off"
  },
  {
    id: "rental", name: "Equipment rental", job: "Hire",
    output: "Camera kits on hire", unit: "kit", resource: "Camera kit 04",
    steps: ["Reserve", "Check out", "Receive return", "Inspect condition"],
    fields: ["Serial number", "Return deadline", "Condition"], proof: "Return inspection"
  },
  {
    id: "film", name: "Film & photography", job: "Shoot",
    output: "Approved scenes", unit: "scene", resource: "Studio A",
    steps: ["Lock shot list", "Book talent", "Capture", "Review takes"],
    fields: ["Call sheet", "Location", "Usage release"], proof: "Director approval"
  },
  {
    id: "post", name: "Post-production", job: "Edit",
    output: "Campaign cutdowns", unit: "cut", resource: "Edit suite",
    steps: ["Ingest footage", "Assemble", "Collect notes", "Export master"],
    fields: ["Version", "Format", "Review link"], proof: "Master approval"
  },
  {
    id: "event", name: "Live events", job: "Show",
    output: "Conference sessions", unit: "session", resource: "Main hall",
    steps: ["Advance venue", "Load in", "Run show", "Strike"],
    fields: ["Venue", "Run of show", "Audience size"], proof: "Producer sign-off"
  },
  {
    id: "crew", name: "Staffing & vendors", job: "Assignment",
    output: "Technician coverage", unit: "minute", resource: "Audio technician",
    steps: ["Confirm brief", "Match skills", "Check in", "Approve time"],
    fields: ["Role", "Skill requirement", "Shift"], proof: "Approved timesheet"
  }
];
if (typeof module !== "undefined") module.exports = profiles;
