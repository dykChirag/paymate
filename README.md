# PAYMATE.AI

This workspace contains the customer portal and employee CRM for a payment complaint investigation platform. The first milestone provides application entry points and tooling. Workflow implementation and verification status are tracked in [the implementation plan](docs/IMPLEMENTATION_PLAN.md).

## Local development

Use Node 22.13 or newer and the pnpm version declared in package.json. Run `corepack pnpm install`, then `corepack pnpm dev` from this directory. Open http://localhost:3000 for customer support or http://localhost:3001/dashboard for operations. With pnpm on PATH, use `pnpm dev` directly.

Run `pnpm build`, `pnpm typecheck`, `pnpm lint` and `pnpm test` to check the workspace. The Playwright command is reserved for the customer and approval journeys in Phase 11. Copy the relevant variables from .env.example into each app's .env.local when configuring integrations.
