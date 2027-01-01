import test from "node:test";
import assert from "node:assert/strict";
import { spotifyCatalog } from "../server/spotify.mjs";

test("Spotify search keeps secrets server-side, supports queryIndex, normalizes tracks and caches per query", async () => {
  const calls = [];
  const catalog = spotifyCatalog({
    clientId: "test-id",
    clientSecret: "test-secret",
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.includes("api/token"))
        return new Response(
          JSON.stringify({ access_token: "test-token", expires_in: 3600 }),
        );
      return new Response(
        JSON.stringify({
          tracks: {
            items: [
              null,
              {
                id: "1234567890123456789012",
                name: "Quiet song",
                artists: [{ name: "Artist" }],
              },
              { id: "bad", name: "Invalid" },
            ],
          },
        }),
      );
    },
  });
  const first = await catalog("low", 0);
  assert.equal(first.source, "spotify");
  assert.equal(first.queryIndex, 0);
  assert.equal(first.tracks.length, 1);
  assert.equal(
    first.tracks[0].url,
    "https://open.spotify.com/track/1234567890123456789012",
  );
  // Cached hit for queryIndex 0
  assert.deepEqual(await catalog("low", 0), first);
  assert.equal(calls.length, 2);

  // Separate queryIndex 1 triggers a distinct search query and cache entry
  const second = await catalog("low", 1);
  assert.equal(second.queryIndex, 1);
  assert.equal(calls.length, 3);
  assert.equal(new URL(calls[1].url).searchParams.get("q"), "comfort acoustic");
  assert.equal(new URL(calls[2].url).searchParams.get("q"), "uplifting indie");
  assert.equal(calls[1].options.headers.Authorization, "Bearer test-token");
  assert.ok(!JSON.stringify(first).includes("test-secret"));

  await assert.rejects(() => catalog("low", 3));
});

test("Spotify refreshes an expired token and respects rate limits", async () => {
  let tokenCalls = 0;
  let searchCalls = 0;
  const catalog = spotifyCatalog({
    clientId: "id",
    clientSecret: "secret",
    fetchImpl: async (url) => {
      if (url.includes("api/token")) {
        tokenCalls++;
        return new Response(
          JSON.stringify({
            access_token: "token" + tokenCalls,
            expires_in: 3600,
          }),
        );
      }
      searchCalls++;
      return new Response("{}", {
        status: searchCalls === 1 ? 401 : 429,
        headers: { "retry-after": "60" },
      });
    },
  });
  assert.equal((await catalog("tense")).reason, "rate_limited");
  assert.equal(tokenCalls, 2);
  assert.equal(searchCalls, 2);
  assert.equal((await catalog("happy")).reason, "rate_limited");
  assert.equal(searchCalls, 2);
});

test("Spotify failures never leak provider credentials or invent tracks", async () => {
  const catalog = spotifyCatalog({
    clientId: "id",
    clientSecret: "secret",
    fetchImpl: async () => {
      throw new Error("secret in provider error");
    },
  });
  assert.deepEqual(await catalog("calm"), {
    source: "suggestions",
    queryIndex: 0,
    reason: "unavailable",
    tracks: [],
  });
});
