# PAYMATE.AI implementation plan

## Architecture

Customer intake and employee operations run as separate Next.js applications. Both will use the same Supabase database. Organization membership and verified customer identity will scope access. The model may request named tools. Only server-side services may run those tools. Refunds will use integer paise, transactional reservations and idempotency keys. A durable worker will reconcile uncertain outcomes before issuing further actions. SSE will replay persisted activity events independently of worker execution.

## Delivery and acceptance gates

| Phase | Deliverable | Acceptance check | Progress |
| --- | --- | --- | --- |
| 1 | pnpm workspace, Turbo graph, app entry points, shared package manifests | Install dependencies, build, lint, typecheck and run workspace tests | Source initialized. Dependency installation blocked in this environment |
| 2 | Shared TypeScript and ESLint configuration, Tailwind tokens, accessible shadcn primitives | Render and keyboard-test shared controls in both apps | Configuration started |
| 3 | Complaint form and five CRM views with typed fixtures | Exercise navigation, validation, filters and empty states at mobile and desktop widths | Planned |
| 4 | Tenant-aware SQL schema, private evidence bucket, Supabase Auth and RLS | Test two organizations, two customers and forbidden access | Planned |
| 5 | Database-backed submissions, tracking and scoped CRM APIs | Submit as one customer, inspect as authorized staff and verify persistence | Planned |
| 6 | Three sandbox gateway adapters and deterministic refund policy | Test normalized statuses, ownership, exact balances, approval limits and duplicates | Planned |
| 7 | Bounded tool loop and atomic case transitions | Reject unknown tools, invalid inputs and illegal transitions | Planned |
| 8 | Human decisions, durable verification jobs and append-only activity | Exercise concurrent requests, worker restart and uncertain outcomes | Planned |
| 9 | Replayable SSE and dashboard aggregates | Reconnect from an event ID and reconcile KPIs against database records | Planned |
| 10 | Signed ElevenLabs sessions, transcript and editable extracted fields | Test microphone denial, text fallback and review before submission | Planned |
| 11 | Restricted sandbox scenarios, Playwright journeys, accessibility and deployment docs | Demonstrate autonomous resolution and human approval. Verify failed and pending refunds stay open | Planned |

Update this record after each gate. Keep demo data separate from production tenants.

Customer portal: implemented responsive static complaint intake with dependent issue types, optional payment details, evidence selection, consent and local review. API submission remains pending.
