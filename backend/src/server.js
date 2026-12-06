import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { verifyTransaction } from "./services/transactionVerifier.js";
import { traceWallet } from "./services/tracer.js";
import { scoreRisk } from "./services/risk.js";
import { lookupVasp } from "./services/attribution.js";
import { lookup as btcLookup, trace as btcTrace } from "./services/bitcoinTracer.js";
import { clearExpiredCache } from "./services/mempoolClient.js";
import {
  getSolanaHistory,
  isSolanaAddress,
  isSolanaSignature,
  solanaHistoryPageSize
} from "./services/solanaHistory.js";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (_, res) => res.json({ ok: true, mode: "live" }));

async function requireAuth(req, res, next) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabasePublishableKey) {
    return res.status(503).json({ error: "Authentication is not configured on this server." });
  }

  const token = req.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: "Sign in to use the tracker." });

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/+$/, "")}/auth/v1/user`, {
      headers: {
        apikey: supabasePublishableKey,
        Authorization: `Bearer ${token}`
      },
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) {
      const status = [400, 401, 403].includes(response.status) ? 401 : 502;
      return res.status(status).json({
        error: status === 401 ? "Your session is invalid or expired. Please sign in again." : "Authentication service is unavailable."
      });
    }

    const user = await response.json();
    if (!user?.id) return res.status(401).json({ error: "Your session is invalid or expired. Please sign in again." });
    next();
  } catch (error) {
    console.error("Supabase session validation failed:", error);
    res.status(502).json({ error: "Authentication service is unavailable." });
  }
}

app.use("/api", requireAuth);

app.post("/api/verify", async (req, res) => {
  try { res.json(await verifyTransaction(req.body)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.post("/api/trace", async (req, res) => {
  try { res.json(await traceWallet(req.body)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.post("/api/risk", (req, res) => {
  try { res.json(scoreRisk(req.body)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

app.post("/api/attribution", (req, res) => {
  try { res.json(lookupVasp(req.body)); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

setInterval(clearExpiredCache, 10 * 60 * 1000).unref?.();

app.post("/api/btc/lookup", async (req, res) => {
  try {
    const { network = "testnet4", query } = req.body || {};
    res.json(await btcLookup(network, query));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post("/api/btc/trace", async (req, res) => {
  try {
    const { network = "testnet4", query, hops } = req.body || {};
    res.json(await btcTrace(network, query, hops));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post("/api/solana/history", async (req, res) => {
  const { address, before, until, limit } = req.body || {};
  if (!isSolanaAddress(address)) {
    return res.status(400).json({ error: "A valid Solana wallet address is required." });
  }
  if (before && !isSolanaSignature(before)) {
    return res.status(400).json({ error: "The history cursor is invalid." });
  }
  if (until && !isSolanaSignature(until)) {
    return res.status(400).json({ error: "The history boundary is invalid." });
  }

  try {
    res.json(await getSolanaHistory({
      address,
      before,
      until,
      limit: limit ?? solanaHistoryPageSize
    }));
  } catch (error) {
    console.error("Solana history lookup failed:", error);
    res.status(502).json({ error: "Solana RPC could not return this history page. Please retry." });
  }
});

const port = process.env.PORT || 4000;

if (!process.env.VERCEL) {
  app.listen(port, () => console.log(`API running on http://localhost:${port}`));
}

export default app;
