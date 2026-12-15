// Generated from migrations/0001_logistics.sql. Keep in sync.
export const schema={
 "shipments": "CREATE TABLE IF NOT EXISTS shipments (id TEXT PRIMARY KEY, order_no TEXT NOT NULL COLLATE NOCASE UNIQUE, revision INTEGER NOT NULL, updated TEXT NOT NULL, body TEXT NOT NULL)",
 "outbound_files": "CREATE TABLE IF NOT EXISTS outbound_files (\n  owner TEXT NOT NULL, scope TEXT NOT NULL, id TEXT NOT NULL,\n  name TEXT NOT NULL, category TEXT NOT NULL, ref TEXT NOT NULL,\n  bytes INTEGER NOT NULL, actor TEXT NOT NULL, created TEXT NOT NULL,\n  archived INTEGER NOT NULL DEFAULT 0, changed_by TEXT, changed_at TEXT,\n  PRIMARY KEY(owner,scope,id))",
 "customs_cases": "CREATE TABLE IF NOT EXISTS customs_cases (id TEXT PRIMARY KEY,ref TEXT UNIQUE COLLATE NOCASE, revision INTEGER NOT NULL,updated TEXT,body TEXT NOT NULL)",
 "inbound_shipments": "CREATE TABLE IF NOT EXISTS inbound_shipments (id TEXT PRIMARY KEY, reference TEXT COLLATE NOCASE NOT NULL UNIQUE, revision INTEGER NOT NULL, body TEXT NOT NULL, updated TEXT NOT NULL)",
 "print_register": "CREATE TABLE IF NOT EXISTS print_register (\n  kind INTEGER NOT NULL, number TEXT COLLATE NOCASE NOT NULL, shipment TEXT NOT NULL,\n  scope TEXT NOT NULL, PRIMARY KEY(kind,number))",
 "logistics_quotes": "CREATE TABLE IF NOT EXISTS logistics_quotes (id TEXT PRIMARY KEY,kind TEXT,revision INTEGER,updated TEXT,body TEXT NOT NULL)",
 "mail_directory": "CREATE TABLE IF NOT EXISTS mail_directory (id INTEGER PRIMARY KEY,revision INTEGER,body TEXT,actor TEXT,updated TEXT)",
 "mail_events": "CREATE TABLE IF NOT EXISTS mail_events (id TEXT PRIMARY KEY,stamp TEXT,subject TEXT,status TEXT,matched INTEGER,missing TEXT,attempts INTEGER)",
 "desk_sessions": "CREATE TABLE IF NOT EXISTS desk_sessions (id TEXT PRIMARY KEY, username TEXT NOT NULL, proof TEXT NOT NULL, expires INTEGER NOT NULL)",
 "desk_login_limits": "CREATE TABLE IF NOT EXISTS desk_login_limits (id TEXT PRIMARY KEY, attempts INTEGER, until_ms INTEGER)",
 "staff_accounts": "CREATE TABLE IF NOT EXISTS staff_accounts (username TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1)",
 "inbound_import_tracker": "CREATE TABLE IF NOT EXISTS inbound_import_tracker (id TEXT PRIMARY KEY, body TEXT NOT NULL, revision INTEGER NOT NULL)"
};
