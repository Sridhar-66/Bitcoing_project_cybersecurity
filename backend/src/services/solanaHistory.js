import { Connection, PublicKey } from "@solana/web3.js";

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;
let connection;

export function isSolanaAddress(address) {
  if (typeof address !== "string" || !address.trim()) return false;
  try {
    new PublicKey(address);
    return true;
  } catch {
    return false;
  }
}

export function isSolanaSignature(signature) {
  return typeof signature === "string" && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature);
}

function getConnection() {
  if (!connection) {
    const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
    connection = new Connection(rpcUrl, "confirmed");
  }
  return connection;
}

function getAccountAddress(account) {
  return typeof account === "string" ? account : account?.pubkey?.toBase58?.();
}

function transferFromInstruction(instruction) {
  const parsed = instruction?.parsed;
  const info = parsed?.info;
  if (!info) return null;

  if (parsed.type === "transfer" && info.lamports != null) {
    return {
      sender: info.source,
      receiver: info.destination,
      amount: Number(info.lamports) / 1e9,
      asset: "SOL"
    };
  }

  if ((parsed.type === "transfer" || parsed.type === "transferChecked") &&
      (info.amount != null || info.tokenAmount?.amount != null)) {
    return {
      sender: info.source,
      receiver: info.destination,
      amount: info.tokenAmount?.uiAmountString ?? String(info.amount ?? info.tokenAmount.amount),
      asset: info.mint || "SPL token",
      authority: info.authority || null
    };
  }

  return null;
}

export function normalizeSolanaTransaction(address, signatureInfo, transaction) {
  const message = transaction?.transaction?.message;
  const instructions = [
    ...(message?.instructions || []),
    ...(transaction?.meta?.innerInstructions || []).flatMap(({ instructions: inner }) => inner || [])
  ];
  const transfers = instructions.map(transferFromInstruction).filter(Boolean);
  const accounts = [...new Set((message?.accountKeys || []).map(getAccountAddress).filter(Boolean))];
  const counterparties = [...new Set([
    ...accounts.filter(account => account !== address),
    ...transfers.flatMap(({ sender, receiver }) => [sender, receiver]).filter(account => account && account !== address)
  ])];
  const failed = Boolean(signatureInfo.err || transaction?.meta?.err);

  return {
    signature: signatureInfo.signature,
    slot: signatureInfo.slot ?? transaction?.slot ?? null,
    blockTime: signatureInfo.blockTime ?? transaction?.blockTime ?? null,
    status: failed ? "FAILED" : transaction ? "SUCCESS" : "DETAILS_UNAVAILABLE",
    error: signatureInfo.err || transaction?.meta?.err || null,
    fee: transaction?.meta?.fee == null ? null : transaction.meta.fee / 1e9,
    transfers,
    counterparties
  };
}

async function mapWithConcurrency(items, concurrency, callback) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await callback(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

export async function getSolanaHistory({ address, before, until, limit } = {}, rpc = getConnection()) {
  if (!isSolanaAddress(address)) throw new Error("A valid Solana wallet address is required.");
  if (before && !isSolanaSignature(before)) throw new Error("The history cursor is invalid.");
  if (until && !isSolanaSignature(until)) throw new Error("The history boundary is invalid.");

  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(limit) || DEFAULT_PAGE_SIZE));
  const options = { limit: pageSize, commitment: "confirmed" };
  if (before) options.before = before;
  if (until) options.until = until;

  const signatures = await rpc.getSignaturesForAddress(new PublicKey(address), options);
  const transactions = await mapWithConcurrency(signatures, 5, async signatureInfo => {
    const transaction = await rpc.getParsedTransaction(signatureInfo.signature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0
    });
    return normalizeSolanaTransaction(address, signatureInfo, transaction);
  });

  return {
    address,
    transactions,
    nextCursor: signatures.length ? signatures[signatures.length - 1].signature : null,
    hasMore: signatures.length === pageSize,
    pageSize,
    mode: "LIVE_SOLANA_RPC"
  };
}

export const solanaHistoryPageSize = DEFAULT_PAGE_SIZE;
