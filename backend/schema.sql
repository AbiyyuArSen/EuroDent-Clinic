PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS clinic(
  id INTEGER PRIMARY KEY CHECK (id=1), name TEXT NOT NULL, branch TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT UNIQUE COLLATE NOCASE NOT NULL,
  password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('kasir','admin','manajemen')),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, uid INTEGER NOT NULL REFERENCES users, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS patients(
  id INTEGER PRIMARY KEY, rm TEXT COLLATE NOCASE NOT NULL UNIQUE, name TEXT NOT NULL,
  phone TEXT NOT NULL, address TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS invoices(
  id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, date TEXT NOT NULL, created TEXT NOT NULL,
  patient INTEGER REFERENCES patients, cashier INTEGER NOT NULL REFERENCES users, category TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('DEPOSIT','PERAWATAN','MANUAL')),
  subtotal INTEGER NOT NULL CHECK(subtotal>0), discount INTEGER NOT NULL CHECK(discount>=0 AND discount<=subtotal),
  fee INTEGER NOT NULL CHECK(fee>=0), total INTEGER NOT NULL CHECK(total=subtotal-discount+fee AND total>0),
  status TEXT NOT NULL CHECK(status IN ('BELUM','SEBAGIAN','LUNAS','BATAL')),
  reason TEXT, revision INTEGER NOT NULL DEFAULT 0,
  CHECK(patient IS NOT NULL OR type='MANUAL')
);
CREATE INDEX IF NOT EXISTS by_date ON invoices(date);
CREATE INDEX IF NOT EXISTS by_patient ON invoices(patient);
CREATE TABLE IF NOT EXISTS items(
  id INTEGER PRIMARY KEY, invoice INTEGER NOT NULL REFERENCES invoices, label TEXT NOT NULL,
  tooth TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty>0), price INTEGER NOT NULL CHECK(price>0),
  discount INTEGER NOT NULL CHECK(discount>=0 AND discount<=qty*price)
);
CREATE TABLE IF NOT EXISTS deposits(
  id INTEGER PRIMARY KEY, source INTEGER NOT NULL UNIQUE REFERENCES invoices,
  patient INTEGER NOT NULL REFERENCES patients, amount INTEGER NOT NULL CHECK(amount>0),
  balance INTEGER NOT NULL CHECK(balance BETWEEN 0 AND amount)
);
CREATE INDEX IF NOT EXISTS patient_balances ON deposits(patient);
CREATE TABLE IF NOT EXISTS uses(
  id INTEGER PRIMARY KEY, deposit INTEGER NOT NULL REFERENCES deposits, invoice INTEGER NOT NULL REFERENCES invoices,
  amount INTEGER NOT NULL CHECK(amount>0), date TEXT NOT NULL, cashier INTEGER NOT NULL REFERENCES users
);
CREATE INDEX IF NOT EXISTS uses_invoice ON uses(invoice);
CREATE INDEX IF NOT EXISTS uses_deposit ON uses(deposit);
CREATE TABLE IF NOT EXISTS payments(
  id INTEGER PRIMARY KEY, invoice INTEGER NOT NULL REFERENCES invoices, date TEXT NOT NULL, cashier INTEGER NOT NULL REFERENCES users,
  method TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), tendered INTEGER NOT NULL CHECK(tendered>=amount),
  reference TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS payment_invoice ON payments(invoice);
CREATE INDEX IF NOT EXISTS payment_dates ON payments(date);
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor INTEGER NOT NULL REFERENCES users, action TEXT NOT NULL,
  ref TEXT NOT NULL, detail TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS audit_readonly BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'Audit tetap'); END;
CREATE TRIGGER IF NOT EXISTS audit_nodelete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'Audit tetap'); END;
CREATE TABLE IF NOT EXISTS requests(
  actor INTEGER NOT NULL REFERENCES users, key TEXT NOT NULL, fingerprint TEXT NOT NULL, result TEXT NOT NULL,
  PRIMARY KEY(actor,key)
);
CREATE VIEW IF NOT EXISTS register AS
  SELECT i.*,p.name AS patientName,p.rm,u.name AS cashierName,
    COALESCE((SELECT sum(amount) FROM payments WHERE invoice=i.id),0) AS cash,
    COALESCE((SELECT sum(amount) FROM uses WHERE invoice=i.id),0) AS used
  FROM invoices i LEFT JOIN patients p ON i.patient=p.id JOIN users u ON i.cashier=u.id;
CREATE VIEW IF NOT EXISTS records AS
  SELECT *, CASE WHEN status='BATAL' THEN 0 ELSE total-cash-used END AS due FROM register;
CREATE VIEW IF NOT EXISTS balances AS
  SELECT p.*, COALESCE((SELECT SUM(balance) FROM deposits d WHERE d.patient=p.id),0) AS balance,
  COALESCE((SELECT SUM(due) FROM records i WHERE i.patient=p.id AND i.status IN ('BELUM','SEBAGIAN')),0) AS due
  FROM patients p;
