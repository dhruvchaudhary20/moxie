import { DatabaseSync } from "node:sqlite";

function toLibsqlArg(value) {
  if (value === null || value === undefined) return { type: "null" };
  if (typeof value === "boolean")
    return { type: "integer", value: value ? "1" : "0" };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { type: "integer", value: String(value) }
      : { type: "float", value };
  }
  return { type: "text", value: String(value) };
}

function fromLibsqlValue(cell) {
  if (!cell || cell.type === "null") return null;
  if (cell.type === "integer" || cell.type === "float")
    return Number(cell.value);
  return cell.value ?? null;
}

function decodeRows(result) {
  const cols = (result?.cols ?? []).map((col) => col.name);
  return (result?.rows ?? []).map((row) => {
    const obj = {};
    for (let i = 0; i < cols.length; i++) {
      obj[cols[i]] = fromLibsqlValue(row[i]);
    }
    return obj;
  });
}

function normalizeTursoUrl(raw) {
  const trimmed = String(raw).trim().replace(/\/+$/, "");
  if (trimmed.startsWith("libsql://"))
    return `https://${trimmed.slice("libsql://".length)}`;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://"))
    return trimmed;
  throw new Error(
    "TURSO_DATABASE_URL must start with libsql://, https://, or http://",
  );
}

function splitSqlStatements(sql) {
  return sql
    .split(";")
    .map((stmt) => stmt.trim())
    .filter(Boolean);
}

/**
 * Opens either a local built-in SQLite database (`node:sqlite`) or a remote
 * Turso/libSQL database over the zero-dependency HTTP `/v2/pipeline` API.
 * Both modes expose the exact same async `init / one / all / run / close` API.
 */
export function openDatabase({
  database = ":memory:",
  tursoUrl = process.env.TURSO_DATABASE_URL,
  tursoToken = process.env.TURSO_AUTH_TOKEN,
  fetchImpl = fetch,
} = {}) {
  if (tursoUrl) {
    const baseUrl = normalizeTursoUrl(tursoUrl);
    if (!tursoToken) {
      throw new Error(
        "TURSO_AUTH_TOKEN is required when TURSO_DATABASE_URL is set.",
      );
    }

    async function pipeline(statements) {
      const requests = [
        { type: "execute", stmt: { sql: "PRAGMA foreign_keys = ON" } },
        ...statements.map((stmt) => ({ type: "execute", stmt })),
        { type: "close" },
      ];
      const response = await fetchImpl(`${baseUrl}/v2/pipeline`, {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: `Bearer ${tursoToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ requests }),
      });
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new Error(
          `Turso request failed (${response.status}): ${body.slice(0, 180)}`,
        );
      }
      const data = await response.json();
      const results = Array.isArray(data.results) ? data.results : [];
      for (const item of results) {
        if (item.type === "error") {
          throw new Error(item.error?.message || "Database error");
        }
      }
      // Drop the leading PRAGMA result and trailing close result.
      return results.slice(1, 1 + statements.length).map((r) => r.response?.result);
    }

    return {
      kind: "turso",
      async init(schemaSql) {
        const stmts = splitSqlStatements(schemaSql).map((sql) => ({ sql }));
        if (stmts.length > 0) await pipeline(stmts);
      },
      async one(sql, ...args) {
        const [result] = await pipeline([
          { sql, args: args.map(toLibsqlArg) },
        ]);
        return decodeRows(result)[0];
      },
      async all(sql, ...args) {
        const [result] = await pipeline([
          { sql, args: args.map(toLibsqlArg) },
        ]);
        return decodeRows(result);
      },
      async run(sql, ...args) {
        const [result] = await pipeline([
          { sql, args: args.map(toLibsqlArg) },
        ]);
        return {
          changes: Number(result?.affected_row_count ?? 0),
          lastInsertRowid:
            result?.last_insert_rowid !== null &&
            result?.last_insert_rowid !== undefined
              ? Number(result.last_insert_rowid)
              : 0,
        };
      },
      async close() {},
    };
  }

  const sqlite = new DatabaseSync(database);
  return {
    kind: "sqlite",
    async init(schemaSql) {
      sqlite.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; ${schemaSql}`);
    },
    async one(sql, ...args) {
      return sqlite.prepare(sql).get(...args);
    },
    async all(sql, ...args) {
      return sqlite.prepare(sql).all(...args);
    },
    async run(sql, ...args) {
      return sqlite.prepare(sql).run(...args);
    },
    async close() {
      sqlite.close();
    },
  };
}
