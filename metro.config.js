const { getDefaultConfig } = require("expo/metro-config");
const http = require("node:http");
const config = getDefaultConfig(__dirname);

for (const ext of ["bin", "mp4"]) {
  if (!config.resolver.assetExts.includes(ext))
    config.resolver.assetExts.push(ext);
}

// Gracefully fall back instead of crashing the whole site if optional media files
// in media/ are renamed or replaced during development.
const previousResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = previousResolveRequest
    ? previousResolveRequest
    : context.resolveRequest;
  try {
    return resolve(context, moduleName, platform);
  } catch (error) {
    if (typeof moduleName === "string" && moduleName.includes("media/")) {
      console.warn(
        `[Moxie] Optional media not found (${moduleName}); using built-in artwork fallback.`,
      );
      return { type: "empty" };
    }
    throw error;
  }
};

const previousMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const next = previousMiddleware
    ? previousMiddleware(middleware, server)
    : middleware;
  return (req, res, nextMiddleware) => {
    if (!req.url.startsWith("/api/") && !req.url.startsWith("/admin"))
      return next(req, res, nextMiddleware);
    const headers = {
      ...req.headers,
      "x-moxie-client-ip":
        req.headers["cf-connecting-ip"] || req.socket.remoteAddress,
    };
    const upstream = http.request(
      {
        hostname: "127.0.0.1",
        port: 8082,
        path: req.url,
        method: req.method,
        headers,
      },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: "The peer service is offline. Please try again later.",
          }),
        );
      }
    });
    req.pipe(upstream);
  };
};
module.exports = config;
