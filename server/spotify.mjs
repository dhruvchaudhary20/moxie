import { musicByMood } from "../shared/music.mjs";

export function spotifyCatalog({
  clientId = process.env.SPOTIFY_CLIENT_ID,
  clientSecret = process.env.SPOTIFY_CLIENT_SECRET,
  fetchImpl = fetch,
} = {}) {
  let token;
  let tokenUntil = 0;
  let pendingToken;
  let retryAfter = 0;
  const cache = new Map();
  async function accessToken() {
    if (token && Date.now() < tokenUntil) return token;
    if (!pendingToken)
      pendingToken = (async () => {
        const response = await fetchImpl(
          "https://accounts.spotify.com/api/token",
          {
            method: "POST",
            signal: AbortSignal.timeout(10000),
            headers: {
              Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: "grant_type=client_credentials",
          },
        );
        if (!response.ok) throw new Error("Spotify authorization unavailable");
        const data = await response.json();
        if (typeof data.access_token !== "string")
          throw new Error("Invalid Spotify response");
        token = data.access_token;
        tokenUntil =
          Date.now() +
          Math.max(0, (Number(data.expires_in) || 3600) - 60) * 1000;
        return token;
      })().finally(() => {
        pendingToken = undefined;
      });
    return pendingToken;
  }
  return async function search(mood, queryIndex = 0) {
    if (!Object.hasOwn(musicByMood, mood)) throw new Error("Unknown mood");
    const directions = musicByMood[mood];
    if (
      !Number.isInteger(queryIndex) ||
      queryIndex < 0 ||
      queryIndex >= directions.length
    )
      throw new Error("Invalid query index");
    const selected = directions[queryIndex];
    if (!clientId || !clientSecret)
      return {
        source: "suggestions",
        tracks: [],
        queryIndex,
        reason: "not_configured",
      };
    const cacheKey = `${mood}:${queryIndex}`;
    const previous = cache.get(cacheKey);
    if (previous && previous.until > Date.now()) return previous.data;
    if (Date.now() < retryAfter)
      return {
        source: "suggestions",
        tracks: [],
        queryIndex,
        reason: "rate_limited",
      };
    try {
      const params = new URLSearchParams({
        q: selected.query,
        type: "track",
        limit: "6",
      });
      let response;
      for (let attempt = 0; attempt < 2; attempt++) {
        response = await fetchImpl(
          `https://api.spotify.com/v1/search?${params}`,
          {
            signal: AbortSignal.timeout(10000),
            headers: { Authorization: `Bearer ${await accessToken()}` },
          },
        );
        if (response.status !== 401) break;
        token = undefined;
      }
      if (response.status === 429) {
        retryAfter =
          Date.now() +
          Math.max(1, Number(response.headers.get("retry-after")) || 30) * 1000;
        return {
          source: "suggestions",
          tracks: [],
          queryIndex,
          reason: "rate_limited",
        };
      }
      if (!response.ok) throw new Error("Spotify search unavailable");
      const body = await response.json();
      const tracks = (body.tracks?.items ?? [])
        .filter(
          (item) =>
            item &&
            /^[a-zA-Z0-9]{22}$/.test(item.id) &&
            typeof item.name === "string",
        )
        .map((item) => ({
          id: item.id,
          name: item.name,
          artist: (item.artists ?? [])
            .map((artist) => artist.name)
            .filter(Boolean)
            .join(", "),
          url: `https://open.spotify.com/track/${item.id}`,
        }));
      const data = { source: "spotify", queryIndex, tracks };
      cache.set(cacheKey, { until: Date.now() + 300000, data });
      return data;
    } catch {
      // Never send credentials, provider payloads, or token errors to the app.
      return {
        source: "suggestions",
        tracks: [],
        queryIndex,
        reason: "unavailable",
      };
    }
  };
}
