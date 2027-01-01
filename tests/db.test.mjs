import test from "node:test";
import assert from "node:assert/strict";
import { openDatabase } from "../server/db.mjs";

test("openDatabase Turso HTTP pipeline encodes args, enables foreign keys, and decodes rows", async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), headers: init.headers });
    const reqs = JSON.parse(init.body).requests;
    return {
      ok: true,
      async json() {
        return {
          results: reqs.map((r) => {
            if (r.type === "close") return { type: "ok", response: { type: "close" } };
            if (r.stmt.sql.startsWith("SELECT")) {
              return {
                type: "ok",
                response: {
                  type: "execute",
                  result: {
                    cols: [{ name: "id" }, { name: "name" }, { name: "score" }, { name: "bio" }],
                    rows: [[
                      { type: "integer", value: "42" },
                      { type: "text", value: "Maya" },
                      { type: "float", value: 4.5 },
                      { type: "null" },
                    ]],
                  },
                },
              };
            }
            return {
              type: "ok",
              response: {
                type: "execute",
                result: { affected_row_count: 1, last_insert_rowid: "7" },
              },
            };
          }),
        };
      },
    };
  };

  const db = openDatabase({
    tursoUrl: "libsql://moxie-demo.turso.io/",
    tursoToken: "tok_test",
    fetchImpl: fakeFetch,
  });
  assert.equal(db.kind, "turso");

  await db.init("CREATE TABLE IF NOT EXISTS a(id INT); CREATE TABLE IF NOT EXISTS b(id INT);");
  assert.equal(calls[0].url, "https://moxie-demo.turso.io/v2/pipeline");
  assert.equal(calls[0].headers.Authorization, "Bearer tok_test");
  assert.equal(calls[0].body.requests[0].stmt.sql, "PRAGMA foreign_keys = ON");
  assert.equal(calls[0].body.requests.length, 4); // pragma + 2 DDL + close

  const inserted = await db.run(
    "INSERT INTO a(id, name, active, bio) VALUES(?,?,?,?)",
    7,
    "Maya",
    true,
    null,
  );
  assert.deepEqual(inserted, { changes: 1, lastInsertRowid: 7 });
  assert.deepEqual(calls[1].body.requests[1].stmt.args, [
    { type: "integer", value: "7" },
    { type: "text", value: "Maya" },
    { type: "integer", value: "1" },
    { type: "null" },
  ]);

  const row = await db.one("SELECT id, name, score, bio FROM a WHERE id=?", 7);
  assert.deepEqual(row, { id: 42, name: "Maya", score: 4.5, bio: null });
});
