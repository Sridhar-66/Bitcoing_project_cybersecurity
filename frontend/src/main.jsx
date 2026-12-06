import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import "./style.css";
import BitcoinView from "./btc/BitcoinView.jsx";
import AuthScreen from "./AuthScreen.jsx";
import SolanaHistory from "./solana/SolanaHistory.jsx";
import SolanaFlowGraph from "./solana/SolanaFlowGraph.jsx";
import { apiFetch } from "./api.js";

function ChainTabs({ tab, setTab, email, onSignOut }) {
  return (
    <div className="chain-tabs">
      <button className={`chain-tab ${tab === "btc" ? "active" : ""}`} onClick={() => setTab("btc")}>
        ₿ Bitcoin Tracker
      </button>
      <button className={`chain-tab ${tab === "sol" ? "active" : ""}`} onClick={() => setTab("sol")}>
        ◎ Solana Fraud Attribution
      </button>
      <div className="session-actions">
        <span>{email}</span>
        <button className="sign-out" onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  );
}

function Root() {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabasePublishableKey =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;
  const [supabase] = useState(() => (
    supabaseUrl && supabasePublishableKey ? createClient(supabaseUrl, supabasePublishableKey) : null
  ));
  const [tab, setTab] = useState("btc");
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      setAuthReady(true);
      setAuthError("");
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError(error.message);
      setSession(data.session);
      setAuthReady(true);
    }).catch(error => {
      if (!active) return;
      setAuthError(error.message || "Unable to restore your session.");
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  if (!supabase) {
    return (
      <main className="auth-page">
        <section className="card auth-card">
          <h1>Authentication setup required</h1>
          <p>Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to enable sign-in.</p>
        </section>
      </main>
    );
  }
  if (!authReady) return <main className="auth-page"><p>Restoring session…</p></main>;
  if (!session) return <AuthScreen supabase={supabase} initialError={authError} />;

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) setAuthError(error.message);
  }

  return (
    <div>
      <ChainTabs tab={tab} setTab={setTab} email={session.user.email} onSignOut={signOut} />
      {authError && <p className="auth-session-error">{authError}</p>}
      {tab === "btc"
        ? <BitcoinView accessToken={session.access_token} />
        : <SolanaView accessToken={session.access_token} />}
    </div>
  );
}

function SolanaView({ accessToken }) {
  const [address, setAddress] = useState("");
  const [history, setHistory] = useState(null);
  const [verify, setVerify] = useState(null);
  const [signature, setSignature] = useState("");
  const [connectedWallet, setConnectedWallet] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingVerify, setLoadingVerify] = useState(false);
  const [error, setError] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [monitoring, setMonitoring] = useState(false);
  const [monitorError, setMonitorError] = useState("");
  const historyRef = useRef(history);
  const [claimedSender, setClaimedSender] = useState("");
  const [claimedReceiver, setClaimedReceiver] = useState("");
  const [claimedAmount, setClaimedAmount] = useState("");

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    if (window.solana && window.solana.isPhantom) {
      window.solana.on("connect", () => {
        setConnectedWallet(window.solana.publicKey.toString());
      });
      window.solana.on("disconnect", () => {
        setConnectedWallet(null);
      });
    }
  }, []);

  async function connectWallet() {
    if (window.solana) {
      try {
        const resp = await window.solana.connect();
        const pubKey = resp.publicKey.toString();
        setConnectedWallet(pubKey);
        setAddress(pubKey);
        setHistory(null);
        setMonitoring(false);
        setError("");
        setMonitorError("");
      } catch (e) {
        alert("Wallet connection rejected: " + e.message);
      }
    } else {
      alert("No Solana browser wallet detected (e.g., Phantom). You can still enter a public wallet address.");
    }
  }

  async function analyze() {
    setLoadingHistory(true);
    setError("");
    setHistory(null);
    setMonitoring(false);
    try {
      const result = await apiFetch("/api/solana/history", accessToken, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: address.trim(), limit: 25 })
      });
      setHistory(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingHistory(false);
    }
  }

  async function loadOlderHistory() {
    if (!history?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError("");
    try {
      const page = await apiFetch("/api/solana/history", accessToken, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address: history.address,
          before: history.nextCursor,
          limit: history.pageSize
        })
      });
      setHistory(current => ({
        ...current,
        ...page,
        transactions: [...current.transactions, ...page.transactions]
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    if (!monitoring || !history) return undefined;
    let active = true;
    let polling = false;

    async function checkForNewTransactions() {
      if (polling) return;
      polling = true;
      try {
        const current = historyRef.current;
        const latestSignature = current?.transactions[0]?.signature;
        const incoming = [];
        let firstPage = null;
        if (!latestSignature) {
          firstPage = await apiFetch("/api/solana/history", accessToken, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              address: current.address,
              limit: 25
            })
          });
          incoming.push(...firstPage.transactions);
        } else {
          let before;
          let hasMore = true;
          while (active && hasMore) {
            const page = await apiFetch("/api/solana/history", accessToken, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                address: current.address,
                until: latestSignature,
                before,
                limit: 100
              })
            });
            if (!page.transactions.length) break;
            incoming.push(...page.transactions);
            before = page.nextCursor;
            hasMore = page.hasMore;
          }
        }

        if (!active) return;
        setMonitorError("");
        if (!incoming.length) return;
        const existing = new Set(historyRef.current.transactions.map(transaction => transaction.signature));
        const newTransactions = incoming.filter(transaction => !existing.has(transaction.signature));
        if (newTransactions.length) {
          setHistory(previous => ({
            ...previous,
            ...(firstPage && {
              nextCursor: firstPage.nextCursor,
              hasMore: firstPage.hasMore,
              pageSize: firstPage.pageSize
            }),
            transactions: [...newTransactions, ...previous.transactions]
          }));
        }
      } catch (err) {
        if (active) setMonitorError(err.message);
      } finally {
        polling = false;
      }
    }

    const timer = window.setInterval(checkForNewTransactions, 15000);
    checkForNewTransactions();
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [monitoring, Boolean(history), accessToken]);

  async function verifyTx() {
    setLoadingVerify(true);
    setVerify(null);
    setVerifyError("");
    try {
      const claimed = {};
      if (claimedSender) claimed.sender = claimedSender;
      if (claimedReceiver) claimed.receiver = claimedReceiver;
      if (claimedAmount) claimed.amount = Number(claimedAmount);

      const result = await apiFetch("/api/verify", accessToken, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signature, claimed: Object.keys(claimed).length ? claimed : null })
      });
      setVerify(result);
    } catch (err) {
      setVerifyError(err.message);
    } finally {
      setLoadingVerify(false);
    }
  }

  function exportEvidenceReport() {
    if (!history) return;
    const report = {
      timestamp: new Date().toISOString(),
      targetAddress: history.address,
      mode: history.mode,
      history: history.transactions,
      verification: verify
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `solana-history-${history.address.substring(0, 8)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="app">
      <header>
        <div>
          <div className="eyebrow">BLOCKCHAIN INTELLIGENCE & FORENSICS</div>
          <h1>Crypto Fraud Attribution</h1>
          <p>On-chain transaction verification, VASP attribution, and fund-flow tracing</p>
        </div>
        <div className="header-actions">
          <div className="badge-mode">
            <span className="badge-dot"></span>
            <span>SOLANA RPC · READ ONLY</span>
          </div>
          <button className="btn-wallet" onClick={connectWallet}>
            {connectedWallet
              ? `${connectedWallet.substring(0, 4)}...${connectedWallet.substring(connectedWallet.length - 4)}`
              : "Connect Wallet"}
          </button>
        </div>
      </header>

      <main>
        <div className="main-grid">
          <section className="card">
            <h2>🔍 Search Solana Wallet History</h2>
            <label htmlFor="solana-address">Public Wallet Address</label>
            <input
              id="solana-address"
              value={address}
              disabled={loadingHistory}
              onChange={event => {
                setAddress(event.target.value);
                setHistory(null);
                setMonitoring(false);
                setError("");
              }}
              onKeyDown={event => event.key === "Enter" && analyze()}
              placeholder="Enter a Solana public address"
            />
            <button className="primary" onClick={analyze} disabled={loadingHistory || !address.trim()}>
              {loadingHistory ? "Loading Solana history…" : "Analyze Fund Flow"}
            </button>
            <p className="muted" style={{ marginTop: 12 }}>
              Search any public Solana address. Login credentials for the wallet owner are not required.
            </p>
            {history && (
              <button
                className={`monitor-button ${monitoring ? "active" : ""}`}
                onClick={() => { setMonitoring(value => !value); setMonitorError(""); }}
              >
                {monitoring ? "Stop live monitoring" : "Monitor new transactions"}
              </button>
            )}
            {monitoring && <p className="muted monitor-status">Checking for new activity every 15 seconds.</p>}
            {monitorError && <p className="request-error">{monitorError}</p>}
          </section>

          <section className="card">
            <h2>⚡ Quick Signature Verification</h2>
            <label htmlFor="tx-signature">Transaction Signature</label>
            <input
              id="tx-signature"
              value={signature}
              onChange={e => setSignature(e.target.value)}
              placeholder="Solana Transaction Signature"
            />
            <div className="input-group">
              <div style={{ flex: 1 }}>
                <label htmlFor="claimed-sender">Claimed Sender (Optional)</label>
                <input
                  id="claimed-sender"
                  value={claimedSender}
                  onChange={e => setClaimedSender(e.target.value)}
                  placeholder="Expected Sender"
                />
              </div>
              <div style={{ flex: 1 }}>
                <label htmlFor="claimed-amount">Claimed Amount (Optional SOL)</label>
                <input
                  id="claimed-amount"
                  value={claimedAmount}
                  onChange={e => setClaimedAmount(e.target.value)}
                  placeholder="Expected Amount"
                />
              </div>
            </div>
            <button className="primary" onClick={verifyTx} disabled={loadingVerify}>
              {loadingVerify ? "Verifying On-Chain..." : "Verify Signature"}
            </button>
            {verifyError && <p className="request-error">{verifyError}</p>}
          </section>
        </div>

        {error && <section className="card error-card">{error}</section>}
        {history && (
          <>
            <div className="history-export">
              <button className="btn-wallet" onClick={exportEvidenceReport}>Export loaded history</button>
              <span className="muted">Data returned by the configured Solana RPC</span>
            </div>
            <SolanaFlowGraph transactions={history.transactions} />
            <SolanaHistory history={history} onLoadMore={loadOlderHistory} loadingMore={loadingMore} />
          </>
        )}

        {verify && (
          <section className="card">
            <h2>📋 On-Chain Verification Verdict</h2>
            <div className="verdict-box">
              <span className={`verdict-badge ${verify.verdict}`}>{verify.verdict}</span>
              <pre>{JSON.stringify(verify, null, 2)}</pre>
            </div>
          </section>
        )}
      </main>

      <footer>
        Public-chain activity is descriptive data and must be independently verified before investigative use.
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<Root />);
