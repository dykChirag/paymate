CREATE SCHEMA IF NOT EXISTS paymate_crm;
CREATE TABLE IF NOT EXISTS paymate_crm.users (
 id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, phone text NOT NULL DEFAULT '', verified boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS paymate_crm.complaints (
 id text PRIMARY KEY, user_id text NOT NULL REFERENCES paymate_crm.users(id),
 category text NOT NULL, issue text NOT NULL, merchant text NOT NULL, amount numeric(14,2) NOT NULL CHECK(amount>=0),
 priority text NOT NULL, status text NOT NULL, owner text NOT NULL, notes text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 resolution text NOT NULL DEFAULT 'Open', resolution_minutes numeric NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS crm_complaints_user ON paymate_crm.complaints(user_id);
CREATE TABLE IF NOT EXISTS paymate_crm.transactions (
 id text PRIMARY KEY, complaint_id text NOT NULL UNIQUE REFERENCES paymate_crm.complaints(id),
 utr text NOT NULL, order_id text NOT NULL, gateway text NOT NULL, method text NOT NULL, payment_status text NOT NULL, order_status text NOT NULL, refund_status text NOT NULL
);
CREATE TABLE IF NOT EXISTS paymate_crm.agent_actions (
 id text PRIMARY KEY, complaint_id text NOT NULL REFERENCES paymate_crm.complaints(id), tool text NOT NULL,
 category text NOT NULL, target text NOT NULL, risk text NOT NULL, policy text NOT NULL, status text NOT NULL, duration text NOT NULL, created_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS paymate_crm.activity (
 id text PRIMARY KEY, complaint_id text REFERENCES paymate_crm.complaints(id), type text NOT NULL,
 actor text NOT NULL, description text NOT NULL, source text NOT NULL, severity text NOT NULL, metadata text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
