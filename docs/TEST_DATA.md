# Test Data — Copy & Paste Pack

Sign in to the app with a configured Supabase account before testing. These are suggested inputs; availability depends on the configured upstream RPC/API.

---

## ₿ BITCOIN TRACKER tab

### Testnet 4 (safe, free coins)

| # | Purpose | Network | Value to paste | Expected result |
|---|---------|---------|----------------|-----------------|
| 1 | ✅ Ledger history (rich data) | Testnet 4 | `tb1qlj64u6fqutr0xue85kl55fx0gt4m4urun25p7q` | History table with hundreds of SENT/RCVD rows (this is the mempool faucet wallet) |
| 2 | ✅ TXID detail view | Testnet 4 | `b3655bcbd229dd0b339e51e22a5c16c302ed2613f155512639ac80f60a887fc1` | Transaction Detail card: inputs/outputs + fee |
| 3 | ✅ Multi-hop graph | Testnet 4 | `tb1qlj64u6fqutr0xue85kl55fx0gt4m4urun25p7q` (depth: 1–2 hops) | Flow graph: faucet → user wallets with amounts on arrows |
| 4 | ❌ Invalid input | Testnet 4 | `rr` | Friendly error: "Please enter a valid Bitcoin address… or 64-character TXID" |
| 5 | ✅ Your own test coins | Testnet 4 | your `tb1q…` address after claiming from the faucet | Your own sends/receives (see docs/TESTNET_GUIDE.md) |

Faucet (free tBTC): https://mempool.space/testnet4/faucet · Explorer: https://mempool.space/testnet4

### Mainnet (real blockchain, read-only analysis)

| # | Purpose | Network | Value to paste | Expected result |
|---|---------|---------|----------------|-----------------|
| 6 | ✅ Genesis-block address (Satoshi) | Mainnet | `1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa` | Thousands of ledger entries; graph fills fast (use 1 hop) |
| 7 | ✅ Recent confirmed TXID | Mainnet | `346c04a6e88b691a67d41eff59a46ef8b6f04394a8c98e060a4242ecda8bc18e` | Transaction Detail: input → Satoshi address + bc1q… recipient |
| 8 | ✅ Exchange cold wallet (fan-out test) | Mainnet | `34xp4vRoCGJym3xR7yCVPFHoCNxv4Twseo` | Binance cold wallet — good for HIGH_FAN_OUT heuristics (1 hop, may take ~30s) |

---

## ◎ SOLANA FRAUD ATTRIBUTION tab

| # | Purpose | Field | Value to paste | Expected result |
|---|---------|-------|----------------|-----------------|
| 9 | Live transaction history | Public Wallet Address | `JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4` | RPC-backed history pages with signatures, transfer senders/receivers, and counterparties |
| 10 | Invalid address handling | Public Wallet Address | `DemoFraudWallet` | Explicit validation error; no synthetic history is displayed |
| 11 | Live monitoring | Search a wallet with activity, then select “Monitor new transactions” | Any valid address | Dashboard checks for new transactions every 15 seconds |
| 12 | Signature verification demo | Transaction Signature | `DEMO_VALID_TX` | Demo verification result (`VERIFIED`) |
| 13 | Failed signature verification demo | Transaction Signature | `DEMO_FAILED_TX` | Demo verification result (`FAILED_ON_CHAIN`) |

---

## Direct API tests (optional, curl)

```bash
# API routes require a Supabase access token from a signed-in user.
# Bitcoin lookup (ledger)
curl -s -X POST https://bitcoingprojectcybersecurity.vercel.app/api/btc/lookup \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -d '{"network":"testnet4","query":"tb1qlj64u6fqutr0xue85kl55fx0gt4m4urun25p7q"}'

# Bitcoin multi-hop trace (graph + heuristic flags)
curl -s -X POST https://bitcoingprojectcybersecurity.vercel.app/api/btc/trace \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -d '{"network":"testnet4","query":"tb1qlj64u6fqutr0xue85kl55fx0gt4m4urun25p7q","hops":2}'

# Bitcoin health
curl -s https://bitcoingprojectcybersecurity.vercel.app/api/health

# Solana history
curl -s -X POST https://bitcoingprojectcybersecurity.vercel.app/api/solana/history \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -d '{"address":"JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4","limit":25}'
```

## What "working" looks like

- **Bitcoin ledger**: chronological table, ▲ SENT / ▼ RCVD rows, BTC amounts, fees, ✅ confirmed / ⏳ mempool status.
- **Solana ledger**: paged public RPC history with each transaction's parsed sender, receiver, amount, asset, and other involved accounts.
- **Graph view**: nodes are wallets, arrows show direction, labels show BTC amounts; orange animated edges = unconfirmed.
- **Flags**: RAPID_FORWARDING / PEEL_CHAIN / HIGH_FAN_OUT cards appear when the traced window contains those patterns.
- **Cross-check**: Bitcoin txids/amounts can be verified on mempool.space; Solana signatures can be verified on a Solana explorer.
