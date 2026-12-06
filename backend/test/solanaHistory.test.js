import test from "node:test";
import assert from "node:assert/strict";
import {
  getSolanaHistory,
  isSolanaAddress,
  normalizeSolanaTransaction
} from "../src/services/solanaHistory.js";

const address = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
const firstSignature = "1".repeat(87);
const secondSignature = "2".repeat(87);

test("history lookup returns each signature with all parsed transfers and counterparties", async () => {
  const calls = [];
  const rpc = {
    async getSignaturesForAddress(_address, options) {
      calls.push(options);
      return [
        { signature: firstSignature, slot: 123, blockTime: 1700000000, err: null },
        { signature: secondSignature, slot: 122, blockTime: 1699999990, err: { InstructionError: [0, "Custom"] } }
      ];
    },
    async getParsedTransaction(signature) {
      if (signature === secondSignature) return null;
      return {
        slot: 123,
        blockTime: 1700000000,
        transaction: {
          message: {
            accountKeys: [
              { pubkey: address },
              { pubkey: "sender-account" },
              { pubkey: "receiver-account" }
            ],
            instructions: [{
              parsed: {
                type: "transfer",
                info: { source: address, destination: "receiver-account", lamports: 1500000000 }
              }
            }]
          }
        },
        meta: {
          err: null,
          fee: 5000,
          innerInstructions: [{
            instructions: [{
              parsed: {
                type: "transferChecked",
                info: {
                  source: "token-source",
                  destination: "token-destination",
                  authority: address,
                  mint: "token-mint",
                  tokenAmount: { uiAmountString: "12.5", amount: "125", decimals: 1 }
                }
              }
            }]
          }]
        }
      };
    }
  };

  const result = await getSolanaHistory({ address, limit: 2 }, rpc);

  assert.deepEqual(calls, [{ limit: 2, commitment: "confirmed" }]);
  assert.equal(result.address, address);
  assert.equal(result.transactions.length, 2);
  assert.deepEqual(result.transactions[0].transfers, [
    { sender: address, receiver: "receiver-account", amount: 1.5, asset: "SOL" },
    { sender: "token-source", receiver: "token-destination", amount: "12.5", asset: "token-mint", authority: address }
  ]);
  assert.ok(result.transactions[0].counterparties.includes("receiver-account"));
  assert.ok(!result.transactions[0].counterparties.includes(address));
  assert.equal(result.transactions[1].status, "FAILED");
  assert.equal(result.hasMore, true);
  assert.equal(result.nextCursor, secondSignature);
});

test("history paging passes its cursor to the RPC and identifies the end of history", async () => {
  let calledOptions;
  const rpc = {
    async getSignaturesForAddress(_address, options) {
      calledOptions = options;
      return [{ signature: firstSignature, slot: 100, blockTime: null, err: null }];
    },
    async getParsedTransaction() {
      return null;
    }
  };

  const result = await getSolanaHistory({ address, before: secondSignature, limit: 25 }, rpc);

  assert.deepEqual(calledOptions, { limit: 25, commitment: "confirmed", before: secondSignature });
  assert.equal(result.transactions[0].status, "DETAILS_UNAVAILABLE");
  assert.equal(result.hasMore, false);
  assert.equal(result.nextCursor, firstSignature);
});

test("address validation rejects demo labels and malformed input", () => {
  assert.equal(isSolanaAddress(address), true);
  assert.equal(isSolanaAddress("DemoFraudWallet"), false);
  assert.equal(isSolanaAddress(""), false);
});

test("normalization retains failed transactions rather than dropping the signature", () => {
  const result = normalizeSolanaTransaction(address, {
    signature: firstSignature,
    err: null,
    slot: 42,
    blockTime: null
  }, {
    transaction: { message: { accountKeys: [{ pubkey: address }], instructions: [] } },
    meta: { err: { InstructionError: [0, "Custom"] }, fee: 5000 }
  });

  assert.equal(result.status, "FAILED");
  assert.deepEqual(result.transfers, []);
  assert.equal(result.fee, 0.000005);
});
