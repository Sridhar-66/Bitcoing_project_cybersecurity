# Setup

## Prerequisites

Node.js and npm are required for the frontend and backend. Rust, Solana CLI, and Anchor are only needed to build or deploy the optional Solana program.

Create a Supabase project, enable email/password authentication, and configure its Site URL and redirect allowlist for the frontend. Set the project's URL and publishable key:

- `frontend/.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and optionally `VITE_API_URL`.
- `backend/.env`: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, optionally `SOLANA_RPC_URL`, and `PORT`.

Use the publishable key, not a secret/service-role key. The backend validates access tokens through Supabase Auth before serving API routes.

## Run locally

In one terminal:

```bash
cd backend
npm install
npm run dev
```

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Solana lookups default to Mainnet and use the public Solana RPC. Configure an archival RPC for complete deep history; public RPC providers may rate-limit or limit retained history. Each history page contains up to 25 transactions, and the dashboard continues paging until the RPC has no older signatures. Live monitoring polls for new activity every 15 seconds.

Run `cd backend && npm test` for backend tests and `cd frontend && npm run build` to validate the frontend.

For current Anchor/Solana installation instructions, use the official Solana and Anchor documentation.
