PRAGMA foreign_keys = ON;

CREATE TABLE business (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL
) STRICT;

-- A party can be both a customer and a supplier. Roles follow the transaction.
CREATE TABLE party (
  business_id TEXT REFERENCES business NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (business_id, id)
) STRICT;

CREATE TABLE demand (
  business_id TEXT REFERENCES business NOT NULL,
  id TEXT NOT NULL,
  requester TEXT NOT NULL,
  reference TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','confirmed','cancelled')),
  PRIMARY KEY (business_id, id),
  FOREIGN KEY (business_id, requester) REFERENCES party
) STRICT;

-- Quantities are integers in the smallest agreed unit (grams, minutes, pieces).
CREATE TABLE line (
  business_id TEXT NOT NULL,
  id TEXT NOT NULL,
  demand_id TEXT NOT NULL,
  description TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL CHECK (length(trim(unit)) > 0),
  due_at INTEGER NOT NULL,
  PRIMARY KEY (business_id, id),
  FOREIGN KEY (business_id, demand_id) REFERENCES demand
) STRICT;

CREATE TABLE work (
  business_id TEXT REFERENCES business NOT NULL,
  id TEXT NOT NULL,
  profile TEXT NOT NULL,
  title TEXT NOT NULL,
  provider TEXT,
  state TEXT NOT NULL DEFAULT 'planned' CHECK (state IN ('planned','active','blocked','done','cancelled')),
  PRIMARY KEY (business_id, id),
  FOREIGN KEY (business_id, provider) REFERENCES party
) STRICT;

-- A batch can serve several lines. A line can require multiple jobs.
CREATE TABLE work_line (
  business_id TEXT NOT NULL,
  work_id TEXT NOT NULL,
  line_id TEXT NOT NULL,
  PRIMARY KEY (business_id, work_id, line_id),
  FOREIGN KEY (business_id, work_id) REFERENCES work,
  FOREIGN KEY (business_id, line_id) REFERENCES line
) STRICT;

CREATE TABLE resource (
  business_id TEXT REFERENCES business NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (business_id, id)
) STRICT;

-- UTC epoch seconds. Endpoints may touch. Each resource is one exclusive slot.
CREATE TABLE booking (
  business_id TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  work_id TEXT NOT NULL,
  starts INTEGER NOT NULL,
  ends INTEGER NOT NULL CHECK (ends > starts),
  PRIMARY KEY (business_id, resource_id, starts),
  FOREIGN KEY (business_id, resource_id) REFERENCES resource,
  FOREIGN KEY (business_id, work_id) REFERENCES work
) STRICT;

CREATE TRIGGER prevent_overlap BEFORE INSERT ON booking
WHEN EXISTS (
  SELECT 1 FROM booking WHERE business_id = NEW.business_id
    AND resource_id = NEW.resource_id AND starts < NEW.ends AND ends > NEW.starts
)
BEGIN SELECT RAISE(ABORT, 'resource busy'); END;

CREATE TRIGGER prevent_booking_edit BEFORE UPDATE ON booking
BEGIN SELECT RAISE(ABORT, 'replace booking in a transaction'); END;

CREATE TABLE receipt (
  business_id TEXT NOT NULL,
  id TEXT NOT NULL,
  work_id TEXT NOT NULL,
  line_id TEXT NOT NULL,
  accepted INTEGER NOT NULL CHECK (accepted > 0),
  accepted_at INTEGER NOT NULL,
  PRIMARY KEY (business_id, id),
  FOREIGN KEY (business_id, work_id, line_id) REFERENCES work_line
) STRICT;

CREATE VIEW balance AS
SELECT l.business_id, l.id AS line_id, l.unit, l.due_at, d.state,
       l.quantity - coalesce(sum(r.accepted),0) AS remaining
FROM line l JOIN demand d ON d.business_id=l.business_id AND d.id=l.demand_id
LEFT JOIN receipt r ON r.business_id=l.business_id AND r.line_id=l.id
GROUP BY l.business_id, l.id;

CREATE TRIGGER check_receipt BEFORE INSERT ON receipt
WHEN NOT EXISTS (
  SELECT 1 FROM balance b JOIN work w ON b.business_id=w.business_id
  WHERE b.business_id=NEW.business_id AND b.line_id=NEW.line_id
    AND w.id=NEW.work_id AND w.state IN ('active','done')
    AND b.state='confirmed' AND b.remaining >= NEW.accepted
)
BEGIN SELECT RAISE(ABORT, 'invalid acceptance'); END;

CREATE TRIGGER prevent_receipt_edit BEFORE UPDATE ON receipt
BEGIN SELECT RAISE(ABORT, 'immutable receipt'); END;
CREATE TRIGGER prevent_receipt_delete BEFORE DELETE ON receipt
BEGIN SELECT RAISE(ABORT, 'immutable receipt'); END;
CREATE TRIGGER protect_line BEFORE UPDATE OF quantity, unit, demand_id ON line
WHEN EXISTS (SELECT 1 FROM receipt WHERE business_id=OLD.business_id AND line_id=OLD.id)
BEGIN SELECT RAISE(ABORT, 'line already partially or fully accepted'); END;

CREATE INDEX receipt_by_line ON receipt(business_id,line_id);
CREATE INDEX lines_by_demand ON line(business_id,demand_id);
