import React, { useMemo } from "react";

function shortAddress(address) {
  return address.length > 20 ? `${address.slice(0, 10)}…${address.slice(-8)}` : address;
}

function formatTime(seconds) {
  return seconds == null ? "Time unavailable" : new Date(seconds * 1000).toLocaleString();
}

function summarizeActivity(transactions, targetAddress) {
  const transferTransactions = new Map();
  let transferCount = 0;

  for (const transaction of transactions) {
    for (const transfer of transaction.transfers) {
      transferCount += 1;
      for (const address of new Set([transfer.sender, transfer.receiver])) {
        if (address && address !== targetAddress) {
          if (!transferTransactions.has(address)) transferTransactions.set(address, new Set());
          transferTransactions.get(address).add(transaction.signature);
        }
      }
    }
  }

  const failedCount = transactions.filter(transaction => transaction.status === "FAILED").length;
  const unavailableCount = transactions.filter(transaction => transaction.status === "DETAILS_UNAVAILABLE").length;
  const repeatedCounterparties = [...transferTransactions.values()].filter(signatures => signatures.size > 1).length;
  const signals = [];
  if (failedCount) signals.push(`${failedCount} failed on-chain transaction${failedCount === 1 ? "" : "s"}`);
  if (repeatedCounterparties) signals.push(`${repeatedCounterparties} counterparty address${repeatedCounterparties === 1 ? "" : "es"} appear more than once`);
  if (unavailableCount) signals.push(`${unavailableCount} transaction detail${unavailableCount === 1 ? "" : "s"} unavailable from the RPC`);
  if (!signals.length) signals.push("No notable activity signals in the loaded history");

  return {
    transferCount,
    counterpartyCount: transferTransactions.size,
    failedCount,
    signals
  };
}

export default function SolanaHistory({ history, onLoadMore, loadingMore }) {
  const transactions = history.transactions;
  const summary = useMemo(
    () => summarizeActivity(transactions, history.address),
    [transactions, history.address]
  );

  return (
    <>
      <section className="card">
        <h2>📊 Loaded-History Overview</h2>
        <p className="muted wallet-address">{history.address}</p>
        <div className="tx-meta">
          <span>Transactions loaded: {transactions.length}</span>
          <span>Parsed transfers: {summary.transferCount}</span>
          <span>Transfer counterparties: {summary.counterpartyCount}</span>
        </div>
        <h3 className="section-label">Activity signals</h3>
        <ul className="indicator-list">
          {summary.signals.map(signal => <li key={signal}>{signal}</li>)}
        </ul>
        <p className="muted">These are descriptive on-chain patterns, not proof of fraud or wrongdoing.</p>
      </section>

      <section className="card">
        <h2>🧾 Solana Transaction History</h2>
        {transactions.length === 0 ? (
          <p className="muted">No transactions were returned for this address on the selected RPC.</p>
        ) : (
          <div className="solana-history-list">
            {transactions.map(transaction => (
              <article className="solana-transaction" key={transaction.signature}>
                <div className="solana-transaction-heading">
                  <div>
                    <span className={`transaction-status ${transaction.status.toLowerCase()}`}>
                      {transaction.status.replaceAll("_", " ")}
                    </span>
                    <time>{formatTime(transaction.blockTime)}</time>
                  </div>
                  <code className="transaction-signature">{transaction.signature}</code>
                </div>
                {transaction.transfers.length > 0 ? (
                  <div className="table-scroll">
                    <table className="ledger-table">
                      <thead>
                        <tr><th>Sender</th><th>Receiver</th><th>Amount</th><th>Asset</th><th>Authority</th></tr>
                      </thead>
                      <tbody>
                        {transaction.transfers.map((transfer, index) => (
                          <tr key={`${transfer.sender}-${transfer.receiver}-${index}`}>
                            <td><code>{transfer.sender || "Unknown"}</code></td>
                            <td><code>{transfer.receiver || "Unknown"}</code></td>
                            <td>{transfer.amount}</td>
                            <td>{transfer.asset}</td>
                            <td><code>{transfer.authority || "—"}</code></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="muted">No parsed SOL or SPL transfers were found in this transaction.</p>
                )}
                {transaction.counterparties.length > 0 && (
                  <details>
                    <summary>Other accounts / counterparties ({transaction.counterparties.length})</summary>
                    <ul className="counterparty-list">
                      {transaction.counterparties.map(address => (
                        <li key={address}><code title={address}>{shortAddress(address)}</code></li>
                      ))}
                    </ul>
                  </details>
                )}
                {transaction.error && (
                  <p className="muted">Transaction error: {JSON.stringify(transaction.error)}</p>
                )}
              </article>
            ))}
          </div>
        )}
        {history.hasMore && (
          <button className="primary" onClick={onLoadMore} disabled={loadingMore}>
            {loadingMore ? "Loading older transactions…" : "Load older transactions"}
          </button>
        )}
        {!history.hasMore && transactions.length > 0 && (
          <p className="muted history-end">All transactions available from this RPC have been loaded.</p>
        )}
      </section>
    </>
  );
}
