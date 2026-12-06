import test, { after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

process.env.VERCEL = "1";
process.env.SUPABASE_URL = "https://auth.test";
process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";

const originalFetch = globalThis.fetch;
const authRequests = [];
globalThis.fetch = async (input, options) => {
  if (String(input).startsWith("https://auth.test/")) {
    authRequests.push(options.headers);
    return new Response(JSON.stringify({ id: "test-user" }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  }
  return originalFetch(input, options);
};

const { default: app } = await import("../src/server.js");
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const apiUrl = `http://127.0.0.1:${server.address().port}`;

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
  globalThis.fetch = originalFetch;
});

test("API routes require a valid Supabase-authenticated session", async () => {
  const unauthenticated = await originalFetch(`${apiUrl}/api/risk`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}"
  });
  assert.equal(unauthenticated.status, 401);

  const authenticated = await originalFetch(`${apiUrl}/api/risk`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer test-access-token"
    },
    body: "{}"
  });
  assert.equal(authenticated.status, 200);
  assert.equal(authRequests[0].Authorization, "Bearer test-access-token");
  assert.equal(authRequests[0].apikey, "test-publishable-key");
});
