This is a [Next.js](https://nextjs.org) project for AI School Buddy.

## Getting Started

Install dependencies:

```bash
npm install
```

Create local environment values:

```bash
cp .env.example .env.local
```

Then run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Authentication Baseline (Story 1.2)

- Auth.js credentials provider is configured via `auth.ts`.
- App Router auth handlers are exposed at `src/app/api/auth/[...nextauth]/route.ts`.
- Protected routes and APIs are enforced through `middleware.ts` and `src/lib/auth/require-api-auth.ts`.
- Session includes minimal claims: `user.id`, `user.tenantId`, and `user.role`.
- API envelopes use:
  - success: `{ "data": ..., "meta": ... }`
  - error: `{ "error": { "code": "...", "message": "...", "details": ... } }`

## Environment Variables

- `AUTH_SECRET` (required): auth signing secret.
- `NEXTAUTH_URL` (required): app base URL (for local dev use `http://localhost:3000`).
- `DATABASE_URL` (required by architecture baseline; persistence wiring follows in later stories).
- `AUTH_DEMO_USERS_JSON` (optional): demo credential records used by current MVP credentials flow.

## Validation

Run quality gates:

```bash
npm run test
npm run lint
npm run typecheck
npm run build
```
