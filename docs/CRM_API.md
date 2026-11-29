# CRM REST API

Start the CRM with `pnpm --filter @paymate/crm dev`. The local base URL is `http://localhost:3001/api`. The server reads `DATABASE_URL` from its environment or the root .env file. Use Node 24 for the seed command.

| Resource | Methods | Data |
| --- | --- | --- |
| /dashboard | GET | All-time complaint metrics, category totals, daily cohorts and approval queue |
| /users | GET, POST | Customer profiles and aggregate spending, complaint and refund totals |
| /users/{id} | GET | Customer profile and linked cases with transaction details |
| /complaints | GET, POST | Cases with customer, payment, order and refund fields |
| /complaints/{id} | GET, PATCH | Case details, recorded actions and activity |
| /agent-actions and /agent-actions/{id} | GET | Recorded tool executions |
| /activity and /activity/{id} | GET | Case and employee events |

Collections accept `q`, `page` (from 1) and `limit` (1–100, default 20). Responses contain `data`, `page`, `limit` and `total`. For example, `/api/complaints?status=Awaiting%20approval&limit=5` returns the approval queue. Actions and activity support filtering by `complaint_id`. Amounts are in INR.

### Write requests

Send JSON with `Content-Type: application/json`. Creating a user requires `name` and `email`, with optional `phone`. Creating a complaint requires `user_id`, `category`, `issue`, `merchant` and numeric `amount`, with optional `priority`. PATCH accepts `owner`, `priority`, `notes`, and `status`. `status` must be one of the complaint statuses already used by the workspace. Successful writes to complaints also create an activity event in the same database transaction. Creating a complaint does not create a payment or refund.

### Demo data

Run `pnpm --filter @paymate/crm db:seed` to initialize the dedicated `paymate_crm` schema and insert the fixtures. Repeating the seed preserves existing rows. The CRM screens read these endpoints. Assignment, notes, and status changes are saved with PATCH. The API currently has no authentication or organization-level access control and is intended for local development with fictional data.
