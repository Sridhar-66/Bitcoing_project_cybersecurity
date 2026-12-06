import React, { useMemo } from "react";
import { Background, Controls, MarkerType, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";

function short(address) {
  return address.length > 18 ? `${address.slice(0, 8)}…${address.slice(-6)}` : address;
}

export default function SolanaFlowGraph({ transactions }) {
  const { nodes, edges, shownCount, totalCount } = useMemo(() => {
    const transfers = transactions.flatMap(transaction =>
      transaction.transfers.map((transfer, index) => ({
        ...transfer,
        id: `${transaction.signature}:${index}`
      }))
    );
    const shown = transfers.slice(0, 40);
    const positions = new Map();
    const nodes = [];

    shown.forEach((transfer, index) => {
      for (const [address, x] of [[transfer.sender, 0], [transfer.receiver, 440]]) {
        if (!address || positions.has(address)) continue;
        const position = { x, y: index * 90 };
        positions.set(address, position);
        nodes.push({
          id: address,
          position,
          data: { label: short(address) },
          title: address,
          style: {
            width: 190,
            padding: 10,
            border: "1px solid rgba(15, 23, 42, 0.18)",
            borderRadius: 9,
            color: "#1f2937",
            fontSize: 11,
            fontFamily: "JetBrains Mono, monospace",
            background: "#ffffff"
          }
        });
      }
    });

    const edges = shown
      .filter(transfer => transfer.sender && transfer.receiver)
      .map(transfer => ({
        id: transfer.id,
        source: transfer.sender,
        target: transfer.receiver,
        label: `${transfer.amount} ${transfer.asset}`,
        labelStyle: { fontSize: 10, fill: "#475569" },
        labelBgStyle: { fill: "#ffffff", fillOpacity: 0.95 },
        markerEnd: { type: MarkerType.ArrowClosed, color: "#2563eb" },
        style: { stroke: "#2563eb", strokeWidth: 1.5 }
      }));

    return { nodes, edges, shownCount: shown.length, totalCount: transfers.length };
  }, [transactions]);

  if (!totalCount) return null;

  return (
    <section className="card">
      <h2>🕸️ Observed Transfer Graph</h2>
      <p className="muted">Showing {shownCount} of {totalCount} parsed transfers in the loaded history.</p>
      <div className="solana-graph-container">
        <ReactFlow nodes={nodes} edges={edges} fitView nodesDraggable nodesConnectable={false} proOptions={{ hideAttribution: false }}>
          <Background color="#dbe4f0" gap={18} />
          <Controls />
        </ReactFlow>
      </div>
      <p className="muted">Arrows show parsed transfer direction; token-account addresses may differ from wallet-owner addresses.</p>
    </section>
  );
}
