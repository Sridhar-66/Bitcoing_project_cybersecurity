# Crypto Fraud Attribution & Blockchain Intelligence

An authenticated, read-only blockchain investigation tool. Signed-in users can look up public Solana addresses without the wallet owner's credentials and use the existing Bitcoin tracker.

## Features
- Email/password sign-in and free account registration through Supabase Auth
- Paginated Solana transaction history from the configured RPC, including SOL/SPL transfer senders, receivers, and involved accounts
- Optional live activity polling every 15 seconds
- Descriptive activity signals (not a fraud verdict)
- Transaction signature verification and JSON export
- Existing Bitcoin address history and fund-flow analysis
- Optional Phantom connection to populate the search field; wallet signing is not required

There are no payment gates or wallet-transfer features. User IDs are not resolved to wallets; lookup requires a public Solana address.

## Architecture
- Frontend: React + Vite
- Backend: Node.js + Express
- Auth: Supabase email/password; the API validates each bearer token with Supabase Auth
- Solana data: `getSignaturesForAddress` and parsed transactions from `SOLANA_RPC_URL`

The public Solana RPC can rate-limit requests or have history-retention limits. For deep historical lookups, configure an archival RPC provider. The history view loads every signature available from the configured RPC in pages.

## Configure and run
Create a Supabase project, enable email/password authentication, and configure its Site URL and redirect allowlist for the frontend deployment. Use the project's URL and publishable key (never a secret/service-role key):

- In `frontend/.env`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
- In `backend/.env`, set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and optionally `SOLANA_RPC_URL` and `PORT`.
- Set `VITE_API_URL` in the frontend only when the API is not available at the same origin or the Vite proxy.

Then start the services:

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

Run backend tests with `cd backend && npm test`; build the frontend with `cd frontend && npm run build`.

## Important
On-chain activity and activity signals are not proof of criminal activity. Independently verify evidence before investigative use. The included VASP registry contains synthetic/demo attribution data and must not be treated as real intelligence.
