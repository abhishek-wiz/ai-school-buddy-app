# Development Standards

## Environment Separation

- Development: `.env.local` and `.env.example`
- Staging: `.env.staging`
- Production: `.env.production`

## Naming Conventions

- Route, service, and utility files use `kebab-case` (example: `tenant-guard.ts`).
- Components, types, and classes use `PascalCase` (example: `TeacherQuestionCard.tsx`).
- Variables and functions use `camelCase` (example: `buildWorksheetPayload`).

## API Response Envelopes

- Success envelope:
  - `{ "data": ..., "meta": ... }`
- Error envelope:
  - `{ "error": { "code": "...", "message": "...", "details": ... } }`

## Tenant Scope and RBAC Guardrails

- Multi-tenant boundaries must be enforced in all server-side data access.
- Tenant context extraction should live under `src/lib/tenant`.
- Authentication and role/permission checks should live under `src/lib/auth`.
- Business features in later stories must not bypass tenant and RBAC checks.

## Foundation Scope Constraints

- This scaffold intentionally does not introduce business domain entities or tables.
- Prisma directory is created for migration readiness only.
