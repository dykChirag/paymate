# Complaint investigation

The customer app runs an investigation during `POST /api/complaints` after validating the reviewed form. Groq receives the selected category and issue type. The server validates its investigation track, looks up a submitted payment, UTR or order reference in the CRM ledger, evaluates the financial-action gate, and routes the case to an operations queue. An unavailable model falls back to payment reconciliation. A failed ledger read creates a reconciliation handoff.

The case and its versioned investigation are written in one PostgreSQL insert. Older cases can have an empty investigation. The existing receipt storage, cleanup and email paths still apply. The confirmation and email include the case reference and next step. Receipt contents, customer contacts, credentials and raw transcript text stay outside the planning prompt.

## API

| Endpoint | Use |
|---|---|
| `POST /api/complaints` | Existing multipart intake. A successful response includes `id`, `emailSent`, and `investigation: { state, message }`. |
| `GET /api/agent/reviews` | Read saved investigation traces using the server-side `CRON_SECRET` bearer credential. Optional `caseId` (UUID) and `limit` (1–100). |
| `GET /api/agent/replay` | Inspect the replay request, response and tool schemas. |
| `POST /api/agent/replay` | Run one isolated mock-provider example, e.g. `{"scenario":"PM-022"}`. |

## Policy and verification

The V2 catalogue in `apps/customer/lib/agent/policy-catalog.json` preserves the rule IDs, triggers and dispositions. Checks run against typed server-side evidence. STOP takes precedence over APPROVAL, and both block simulated dispatch. The lab uses fixtures representing verified evidence, including ownership, authorization, available balance, destination, settlement and dispute state. The live intake has customer assertions and CRM reference matches. These require independent ownership and gateway verification before financial execution.

The scenario workbook contains orchestration outcomes. For example, handling a pending reversal automatically can involve tracking an existing payment while the new-refund gate returns STOP. The lab reports the gate for the specific financial action.

The lab at `/agent-lab` replays 28 cases. Each run has its own in-memory reservation ledger. It is intentionally repeatable and does not reserve real funds. A mock acceptance and a verified settlement are separate events. Settlement checks bind currency, original destination, payment, intent, amount and terminal provider status.

## Tests

Run `pnpm test` for deterministic tests. Set `PAYMATE_TEST_MODEL=1` to include the live synthetic Groq contract check. Set `PAYMATE_TEST_NEON=1` to run the synthetic database integration with the existing seeded CRM ledger and the configured model. The Neon test creates a temporary test schema inside a transaction and rolls the transaction back. The customer API test replaces receipt storage and email delivery with test doubles.
