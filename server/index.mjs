import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi } from "./app.mjs";

const usingTurso = Boolean(process.env.TURSO_DATABASE_URL);
const database =
  process.env.DATABASE_PATH ||
  fileURLToPath(new URL("./data/moxie.sqlite", import.meta.url));
if (!usingTurso) mkdirSync(dirname(database), { recursive: true });

const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ||
  "http://localhost:8081,http://127.0.0.1:8081,http://127.0.0.1:4173"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || process.env.API_PORT || 8082);

const { server } = createApi({ database, allowedOrigins });
server.listen(port, host, () =>
  console.log(
    `Moxie API ready on ${host}:${port} (storage: ${usingTurso ? "turso" : "sqlite"}).`,
  ),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => server.close(() => process.exit(0)));
