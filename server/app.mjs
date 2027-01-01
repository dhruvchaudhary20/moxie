import { createServer } from "node:http";
import { openDatabase } from "./db.mjs";
import {
  randomBytes,
  randomUUID,
  createHash,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { musicByMood } from "../shared/music.mjs";
import { roleIds, roomTags } from "../shared/community.mjs";
import { spotifyCatalog } from "./spotify.mjs";

const SESSION_TTL_MS = 90 * 86400000;
const DAY_MS = 86400000;
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const hash = (value) => createHash("sha256").update(value).digest("hex");

const hashPassword = (password) => {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
};

const verifyPassword = (password, stored) => {
  if (typeof stored !== "string" || !stored.includes(":")) return false;
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

const generateRoomCode = () => {
  const bytes = randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++)
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  return code;
};

const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};

const text = (value, max, field) => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    fail(400, `${field} must be 1–${max} characters.`);
  return value.trim();
};

const optionalText = (value, max, field) => {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > max)
    fail(400, `${field} must be at most ${max} characters.`);
  return value.trim() || null;
};

const normalizeEmail = (value) => {
  if (typeof value !== "string") fail(400, "Enter a valid email address.");
  const email = value.trim().toLowerCase();
  if (
    email.length < 5 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    fail(400, "Enter a valid email address.");
  return email;
};

const normalizeTags = (value) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail(400, "Tags must be a list.");
  const unique = [];
  for (const raw of value) {
    if (typeof raw !== "string" || !roomTags.includes(raw))
      fail(400, "Choose valid room tags.");
    if (!unique.includes(raw)) unique.push(raw);
  }
  if (unique.length > 2) fail(400, "Choose up to 2 tags.");
  return unique;
};

const parseTags = (raw) => {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export function createApi({
  database = ":memory:",
  tursoUrl = process.env.TURSO_DATABASE_URL,
  tursoToken = process.env.TURSO_AUTH_TOKEN,
  spotify = spotifyCatalog(),
  clock = Date.now,
  allowedOrigins = [],
} = {}) {
  const db = openDatabase({ database, tursoUrl, tursoToken });
  const ready = db.init(`
    CREATE TABLE IF NOT EXISTS users(
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'general',
      specialty TEXT,
      bio TEXT,
      is_verified_guide INTEGER NOT NULL DEFAULT 0,
      mood TEXT,
      discover_until INTEGER NOT NULL DEFAULT 0,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions(
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      session_until INTEGER NOT NULL,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS invites(
      code_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS connections(
      id TEXT PRIMARY KEY,
      sender TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      created INTEGER NOT NULL,
      UNIQUE(sender,recipient)
    );
    CREATE TABLE IF NOT EXISTS messages(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      connection_id TEXT NOT NULL REFERENCES connections(id) ON DELETE CASCADE,
      sender TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS blocks(
      blocker TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY(blocker,blocked)
    );
    CREATE TABLE IF NOT EXISTS reports(
      id TEXT PRIMARY KEY,
      reporter TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reported TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS circles(
      id TEXT PRIMARY KEY,
      creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      mood_tag TEXT NOT NULL,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS circle_members(
      circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at INTEGER NOT NULL,
      PRIMARY KEY(circle_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS circle_guides(
      id TEXT PRIMARY KEY,
      circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
      author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS circle_messages(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rooms(
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      mood TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      is_private INTEGER NOT NULL DEFAULT 0,
      creator_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      max_members INTEGER NOT NULL DEFAULT 8,
      expires_at INTEGER NOT NULL,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS room_members(
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at INTEGER NOT NULL,
      PRIMARY KEY(room_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS room_messages(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS message_connection ON messages(connection_id,id);
    CREATE INDEX IF NOT EXISTS circle_message_idx ON circle_messages(circle_id,id);
    CREATE INDEX IF NOT EXISTS room_message_idx ON room_messages(room_id,id);
  `);

  const one = (sql, ...args) => db.one(sql, ...args);
  const all = (sql, ...args) => db.all(sql, ...args);
  const run = (sql, ...args) => db.run(sql, ...args);

  const blocked = async (a, b) =>
    await one(
      "SELECT 1 FROM blocks WHERE (blocker=? AND blocked=?) OR (blocker=? AND blocked=?)",
      a,
      b,
      b,
      a,
    );

  const publicUser = (user) => ({
    id: user.id,
    name: user.name,
    role: user.role,
    specialty: user.specialty || null,
    bio: user.bio || null,
    isVerifiedGuide: Boolean(user.is_verified_guide),
  });

  const meUser = (user) => ({
    ...publicUser(user),
    email: user.email,
    mood: user.discover_until > clock() ? user.mood : null,
    discoverable: user.discover_until > clock(),
  });

  const issueSession = async (userId) => {
    const token = randomBytes(32).toString("hex");
    const now = clock();
    await run(
      "DELETE FROM sessions WHERE session_until<=?",
      now,
    );
    await run(
      "INSERT INTO sessions(token_hash,user_id,session_until,created) VALUES(?,?,?,?)",
      hash(token),
      userId,
      now + SESSION_TTL_MS,
      now,
    );
    return token;
  };

  const pruneExpiredRooms = async () => {
    await run("DELETE FROM rooms WHERE expires_at<=?", clock());
  };

  const formatRoom = async (row, userId) => {
    const memberCount = (await one(
      "SELECT COUNT(*) AS count FROM room_members WHERE room_id=?",
      row.id,
    )).count;
    const joined = Boolean(
      await one(
        "SELECT 1 FROM room_members WHERE room_id=? AND user_id=?",
        row.id,
        userId,
      ),
    );
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      mood: row.mood,
      tags: parseTags(row.tags),
      isPrivate: Boolean(row.is_private),
      maxMembers: row.max_members,
      memberCount,
      joined,
      expiresAt: row.expires_at,
      created: row.created,
    };
  };

  const createUniqueRoom = async ({ name, mood, tags, isPrivate, creatorId, maxMembers = 8 }) => {
    let code = generateRoomCode();
    for (let i = 0; i < 10; i++) {
      if (!await one("SELECT 1 FROM rooms WHERE code=?", code)) break;
      code = generateRoomCode();
    }
    const id = randomUUID();
    const now = clock();
    await run(
      "INSERT INTO rooms(id,code,name,mood,tags,is_private,creator_id,max_members,expires_at,created) VALUES(?,?,?,?,?,?,?,?,?,?)",
      id,
      code,
      name,
      mood,
      JSON.stringify(tags),
      isPrivate ? 1 : 0,
      creatorId,
      maxMembers,
      now + DAY_MS,
      now,
    );
    await run(
      "INSERT INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)",
      id,
      creatorId,
      now,
    );
    return await one("SELECT * FROM rooms WHERE id=?", id);
  };

  const formatCircle = async (row, userId) => {
    const creator = await one(
      "SELECT id,name,role,specialty,bio,is_verified_guide FROM users WHERE id=?",
      row.creator_id,
    );
    const memberCount = (await one(
      "SELECT COUNT(*) AS count FROM circle_members WHERE circle_id=?",
      row.id,
    )).count;
    const guideCount = (await one(
      "SELECT COUNT(*) AS count FROM circle_guides WHERE circle_id=?",
      row.id,
    )).count;
    const joined = Boolean(
      await one(
        "SELECT 1 FROM circle_members WHERE circle_id=? AND user_id=?",
        row.id,
        userId,
      ),
    );
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      moodTag: row.mood_tag,
      created: row.created,
      creator: creator ? publicUser(creator) : null,
      memberCount,
      guideCount,
      joined,
      isCreator: row.creator_id === userId,
    };
  };

  const limits = new Map();
  function limit(key, max, window) {
    const now = clock();
    if (limits.size > 10000)
      for (const [k, v] of limits) if (v.until <= now) limits.delete(k);
    const entry = limits.get(key) ?? { count: 0, until: now + window };
    if (entry.until <= now) {
      entry.count = 0;
      entry.until = now + window;
    }
    entry.count++;
    limits.set(key, entry);
    if (entry.count > max)
      fail(429, "Please wait a moment before trying again.");
  }

  async function body(req) {
    let input = "";
    for await (const chunk of req) {
      input += chunk;
      if (Buffer.byteLength(input) > 8192) fail(413, "Request is too large.");
    }
    try {
      const parsed = JSON.parse(input || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error();
      return parsed;
    } catch {
      fail(400, "Invalid request.");
    }
  }

  async function connect(sender, recipient) {
    if (
      sender === recipient ||
      !await one("SELECT id FROM users WHERE id=?", recipient) ||
      await blocked(sender, recipient)
    )
      fail(404, "This person is unavailable.");
    const existing = await one(
      "SELECT * FROM connections WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)",
      sender,
      recipient,
      recipient,
      sender,
    );
    if (existing) return { id: existing.id, status: existing.status };
    const id = randomUUID();
    await run(
      "INSERT INTO connections VALUES(?,?,?,?,?)",
      id,
      sender,
      recipient,
      "pending",
      clock(),
    );
    return { id, status: "pending" };
  }

  async function connection(user, id, accepted = false) {
    const row = await one(
      "SELECT * FROM connections WHERE id=? AND (sender=? OR recipient=?)",
      id,
      user.id,
      user.id,
    );
    if (!row || await blocked(row.sender, row.recipient))
      fail(404, "Connection unavailable.");
    if (accepted && row.status !== "accepted")
      fail(403, "Both people must accept before chatting.");
    return row;
  }

  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    const send = (status, data) => {
      res.writeHead(status);
      res.end(JSON.stringify(data));
    };
    try {
      const origin = req.headers.origin;
      if (origin && !allowedOrigins.includes(origin))
        fail(403, "Origin is not allowed.");
      if (origin) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
      }
      if (req.method === "OPTIONS") {
        res.setHeader(
          "Access-Control-Allow-Headers",
          "Authorization, Content-Type",
        );
        res.setHeader(
          "Access-Control-Allow-Methods",
          "GET, POST, PATCH, DELETE, OPTIONS",
        );
        res.writeHead(204);
        res.end();
        return;
      }
      // Proxy overwrites this header; the server itself only binds to loopback.
      const ip = req.headers["x-moxie-client-ip"] || req.socket.remoteAddress;
      limit(`ip:${ip}`, 400, 60000);
      const url = new URL(req.url, "http://localhost");
      const path = url.pathname;

      if (path === "/api/health" && req.method === "GET")
        return send(200, { ok: true, app: "moxie", storage: db.kind });

      await ready;

      if (path === "/api/music" && req.method === "GET") {
        const mood = url.searchParams.get("mood");
        if (!Object.hasOwn(musicByMood, mood))
          fail(400, "Choose a mood first.");
        const rawIndex = url.searchParams.get("queryIndex");
        let queryIndex = 0;
        if (rawIndex !== null && rawIndex !== "") {
          if (!/^[012]$/.test(rawIndex))
            fail(400, "Query index must be 0, 1, or 2.");
          queryIndex = Number(rawIndex);
        }
        limit(`music:${ip}`, 40, 60000);
        return send(200, await spotify(mood, queryIndex));
      }

      if (path === "/api/auth/register" && req.method === "POST") {
        limit(`signup:${ip}`, 15, 3600000);
        const data = await body(req);
        if (data.consent !== true)
          fail(400, "Please agree to create your Moxie account.");
        const email = normalizeEmail(data.email);
        if (
          typeof data.password !== "string" ||
          data.password.length < 8 ||
          data.password.length > 128
        )
          fail(400, "Password must be 8–128 characters.");
        const name = text(data.name, 30, "Display name");
        const role = data.role;
        if (!roleIds.includes(role)) fail(400, "Choose a valid role.");
        const isSpecialist = role === "specialist";
        const specialty = isSpecialist
          ? text(data.specialty, 60, "Specialty")
          : null;
        const bio = isSpecialist
          ? optionalText(data.bio, 300, "Bio")
          : null;
        if (await one("SELECT id FROM users WHERE email=?", email))
          fail(409, "An account with that email already exists.");
        const id = randomUUID();
        try {
          await run(
            "INSERT INTO users(id,email,password_hash,name,role,specialty,bio,is_verified_guide,created) VALUES(?,?,?,?,?,?,?,?,?)",
            id,
            email,
            hashPassword(data.password),
            name,
            role,
            specialty,
            bio,
            isSpecialist ? 1 : 0,
            clock(),
          );
        } catch (err) {
          if (/UNIQUE/i.test(String(err?.message ?? ""))) {
            fail(409, "An account with that email already exists.");
          }
          throw err;
        }
        const token = await issueSession(id);
        const user = await one("SELECT * FROM users WHERE id=?", id);
        return send(201, { token, user: meUser(user) });
      }

      if (path === "/api/auth/login" && req.method === "POST") {
        limit(`login:${ip}`, 20, 900000);
        const data = await body(req);
        const email = normalizeEmail(data.email);
        if (typeof data.password !== "string" || !data.password)
          fail(400, "Enter your password.");
        const user = await one("SELECT * FROM users WHERE email=?", email);
        if (!user || !verifyPassword(data.password, user.password_hash))
          fail(401, "Email or password did not match.");
        const token = await issueSession(user.id);
        return send(200, { token, user: meUser(user) });
      }

      const auth = req.headers.authorization;
      const tokenStr =
        typeof auth === "string" && /^Bearer [a-f0-9]{64}$/.test(auth)
          ? auth.slice(7)
          : null;
      const session =
        tokenStr &&
        await one(
          "SELECT user_id FROM sessions WHERE token_hash=? AND session_until>?",
          hash(tokenStr),
          clock(),
        );
      const user =
        session && await one("SELECT * FROM users WHERE id=?", session.user_id);
      if (!user)
        fail(
          401,
          "Please sign in to your Moxie account to access Community.",
        );
      limit(`user:${user.id}`, 240, 60000);

      if (path === "/api/auth/logout" && req.method === "POST") {
        await run("DELETE FROM sessions WHERE token_hash=?", hash(tokenStr));
        return send(200, { loggedOut: true });
      }

      if (path === "/api/me" && req.method === "GET")
        return send(200, meUser(user));

      if (path === "/api/me" && req.method === "PATCH") {
        const data = await body(req);
        const name =
          data.name === undefined
            ? user.name
            : text(data.name, 30, "Display name");
        const specialty =
          user.role === "specialist" && data.specialty !== undefined
            ? text(data.specialty, 60, "Specialty")
            : user.specialty;
        const bio =
          user.role === "specialist" && data.bio !== undefined
            ? optionalText(data.bio, 300, "Bio")
            : user.bio;
        const discoverable =
          data.discoverable === undefined
            ? user.discover_until > clock()
            : data.discoverable;
        if (typeof discoverable !== "boolean")
          fail(400, "Choose whether to share your mood.");
        const nextMood = discoverable
          ? data.mood !== undefined
            ? data.mood
            : user.mood
          : null;
        if (discoverable && !Object.hasOwn(musicByMood, nextMood))
          fail(400, "Choose the mood you want to share.");
        const nextUntil =
          discoverable
            ? data.discoverable === true || data.mood !== undefined
              ? clock() + DAY_MS
              : user.discover_until
            : 0;
        await run(
          "UPDATE users SET name=?,specialty=?,bio=?,mood=?,discover_until=? WHERE id=?",
          name,
          specialty,
          bio,
          nextMood,
          nextUntil,
          user.id,
        );
        return send(
          200,
          meUser(await one("SELECT * FROM users WHERE id=?", user.id)),
        );
      }

      if (path === "/api/me" && req.method === "DELETE") {
        await run("DELETE FROM users WHERE id=?", user.id);
        await run(
          "DELETE FROM rooms WHERE NOT EXISTS(SELECT 1 FROM room_members rm WHERE rm.room_id=rooms.id)",
        );
        return send(200, { deleted: true });
      }

      // --- 1-on-1 Invites & Peer Discovery ---
      if (path === "/api/invites" && req.method === "POST") {
        limit(`invite:${user.id}`, 10, 3600000);
        await run(
          "DELETE FROM invites WHERE user_id=? OR expires<=?",
          user.id,
          clock(),
        );
        const code = randomBytes(8).toString("hex").toUpperCase();
        await run(
          "INSERT INTO invites VALUES(?,?,?)",
          hash(code),
          user.id,
          clock() + DAY_MS,
        );
        return send(201, { code, expires: clock() + DAY_MS });
      }

      if (path === "/api/invites/redeem" && req.method === "POST") {
        limit(`redeem:${user.id}`, 10, 60000);
        const data = await body(req);
        const code = text(data.code, 100, "Invite code")
          .toUpperCase()
          .replace(/[\s-]/g, "");
        const invite = await one(
          "SELECT * FROM invites WHERE code_hash=? AND expires>?",
          hash(code),
          clock(),
        );
        if (!invite)
          fail(
            404,
            "This invite is invalid, used, or expired. Ask for a new one.",
          );
        const result = await connect(user.id, invite.user_id);
        await run("DELETE FROM invites WHERE code_hash=?", hash(code));
        return send(201, result);
      }

      if (path === "/api/peers" && req.method === "GET") {
        if (user.discover_until <= clock()) return send(200, { peers: [] });
        const peers = await all(
          `SELECT u.id,u.name,u.role,u.specialty,u.bio,u.is_verified_guide FROM users u
          WHERE u.id<>? AND u.mood=? AND u.discover_until>?
          AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker=? AND b.blocked=u.id) OR (b.blocker=u.id AND b.blocked=?))
          AND NOT EXISTS(SELECT 1 FROM connections c WHERE (c.sender=? AND c.recipient=u.id) OR (c.sender=u.id AND c.recipient=?))
          ORDER BY u.discover_until DESC LIMIT 20`,
          user.id,
          user.mood,
          clock(),
          user.id,
          user.id,
          user.id,
          user.id,
        );
        return send(200, { peers: peers.map(publicUser) });
      }

      if (path === "/api/connections" && req.method === "POST") {
        limit(`requests:${user.id}`, 10, 3600000);
        const data = await body(req);
        const target = await one(
          "SELECT * FROM users WHERE id=? AND discover_until>? AND mood=?",
          text(data.peerId, 36, "Peer"),
          clock(),
          user.mood,
        );
        if (user.discover_until <= clock() || !target)
          fail(404, "This person is no longer discoverable.");
        return send(201, await connect(user.id, target.id));
      }

      if (path === "/api/connections" && req.method === "GET") {
        const rows = await all(
          "SELECT * FROM connections WHERE sender=? OR recipient=? ORDER BY created DESC LIMIT 100",
          user.id,
          user.id,
        );
        const connections = [];
        for (const row of rows) {
          if (await blocked(row.sender, row.recipient)) continue;
          const peer = await one(
            "SELECT id,name,role,specialty,bio,is_verified_guide FROM users WHERE id=?",
            row.sender === user.id ? row.recipient : row.sender,
          );
          if (!peer) continue;
          connections.push({
            id: row.id,
            status: row.status,
            incoming: row.recipient === user.id,
            peer: publicUser(peer),
          });
        }
        return send(200, { connections });
      }

      const action = path.match(
        /^\/api\/connections\/([a-f0-9-]{36})(?:\/(accept|messages))?$/,
      );
      if (action) {
        const row = await connection(user, action[1], action[2] === "messages");
        if (action[2] === "accept" && req.method === "POST") {
          if (row.recipient !== user.id)
            fail(403, "Only the recipient can accept.");
          await run("UPDATE connections SET status='accepted' WHERE id=?", row.id);
          return send(200, { accepted: true });
        }
        if (!action[2] && req.method === "DELETE") {
          await run("DELETE FROM connections WHERE id=?", row.id);
          return send(200, { removed: true });
        }
        if (action[2] === "messages" && req.method === "GET") {
          const messages = (await all(
            "SELECT id,sender,body,created FROM messages WHERE connection_id=? ORDER BY id DESC LIMIT 100",
            row.id,
          )).reverse();
          return send(200, { messages });
        }
        if (action[2] === "messages" && req.method === "POST") {
          limit(`message:${user.id}`, 30, 60000);
          const data = await body(req);
          const message = text(data.body, 1000, "Message");
          const result = await run(
            "INSERT INTO messages(connection_id,sender,body,created) VALUES(?,?,?,?)",
            row.id,
            user.id,
            message,
            clock(),
          );
          return send(201, { id: Number(result.lastInsertRowid) });
        }
      }

      if (
        (path === "/api/blocks" || path === "/api/reports") &&
        req.method === "POST"
      ) {
        const data = await body(req);
        const id = text(data.peerId, 36, "Peer");
        if (id === user.id || !await one("SELECT id FROM users WHERE id=?", id))
          fail(404, "Person unavailable.");
        if (
          !await one(
            "SELECT id FROM connections WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)",
            user.id,
            id,
            id,
            user.id,
          )
        )
          fail(403, "No connection with this person.");
        if (path === "/api/reports")
          await run(
            "INSERT INTO reports VALUES(?,?,?,?,?)",
            randomUUID(),
            user.id,
            id,
            text(data.reason, 500, "Report reason"),
            clock(),
          );
        await run("INSERT OR IGNORE INTO blocks VALUES(?,?)", user.id, id);
        return send(200, { blocked: true, reported: path === "/api/reports" });
      }

      // --- Expert-Led Circles ---
      if (path === "/api/circles" && req.method === "GET") {
        const moodFilter = url.searchParams.get("mood");
        let rows;
        if (moodFilter && moodFilter !== "all") {
          if (!Object.hasOwn(musicByMood, moodFilter))
            fail(400, "Choose a valid mood filter.");
          rows = await all(
            "SELECT * FROM circles WHERE mood_tag=? ORDER BY created DESC LIMIT 100",
            moodFilter,
          );
        } else {
          rows = await all("SELECT * FROM circles ORDER BY created DESC LIMIT 100");
        }
        return send(200, {
          circles: await Promise.all(rows.map((row) => formatCircle(row, user.id))),
        });
      }

      if (path === "/api/circles" && req.method === "POST") {
        if (user.role !== "specialist" || !user.is_verified_guide)
          fail(403, "Only verified Specialist Guides can create Circles.");
        limit(`circleCreate:${user.id}`, 10, 3600000);
        const data = await body(req);
        const title = text(data.title, 80, "Circle title");
        const description = text(data.description, 400, "Circle description");
        if (!Object.hasOwn(musicByMood, data.moodTag))
          fail(400, "Choose a mood tag for this Circle.");
        const id = randomUUID();
        const now = clock();
        await run(
          "INSERT INTO circles(id,creator_id,title,description,mood_tag,created) VALUES(?,?,?,?,?,?)",
          id,
          user.id,
          title,
          description,
          data.moodTag,
          now,
        );
        await run(
          "INSERT INTO circle_members(circle_id,user_id,joined_at) VALUES(?,?,?)",
          id,
          user.id,
          now,
        );
        const created = await one("SELECT * FROM circles WHERE id=?", id);
        return send(201, { circle: await formatCircle(created, user.id) });
      }

      const circleMatch = path.match(
        /^\/api\/circles\/([a-f0-9-]{36})(?:\/(join|leave|guides|messages)(?:\/([a-f0-9-]{36}))?)?$/,
      );
      if (circleMatch) {
        const [, circleId, sub, guideId] = circleMatch;
        const circleRow = await one("SELECT * FROM circles WHERE id=?", circleId);
        if (!circleRow) fail(404, "Circle not found.");
        const isMember = Boolean(
          await one(
            "SELECT 1 FROM circle_members WHERE circle_id=? AND user_id=?",
            circleId,
            user.id,
          ),
        );
        const isCreator = circleRow.creator_id === user.id;

        if (!sub && req.method === "GET") {
          const guides = isMember
            ? (await all(
                `SELECT g.*, u.name AS author_name, u.specialty AS author_specialty, u.is_verified_guide AS author_verified
                FROM circle_guides g JOIN users u ON u.id=g.author_id
                WHERE g.circle_id=? ORDER BY g.pinned DESC, g.created DESC LIMIT 50`,
                circleId,
              )).map((g) => ({
                id: g.id,
                title: g.title,
                body: g.body,
                pinned: Boolean(g.pinned),
                created: g.created,
                author: {
                  id: g.author_id,
                  name: g.author_name,
                  specialty: g.author_specialty,
                  isVerifiedGuide: Boolean(g.author_verified),
                },
              }))
            : [];
          const messages = isMember
            ? ((await all(
                `SELECT m.id, m.sender_id, m.body, m.created, u.name, u.role, u.specialty, u.is_verified_guide
                FROM circle_messages m JOIN users u ON u.id=m.sender_id
                WHERE m.circle_id=?
                  AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker=? AND b.blocked=m.sender_id) OR (b.blocker=m.sender_id AND b.blocked=?))
                ORDER BY m.id DESC LIMIT 100`,
                circleId,
                user.id,
                user.id,
              )).reverse()).map((m) => ({
                  id: m.id,
                  senderId: m.sender_id,
                  body: m.body,
                  created: m.created,
                  sender: {
                    id: m.sender_id,
                    name: m.name,
                    role: m.role,
                    specialty: m.specialty,
                    isVerifiedGuide: Boolean(m.is_verified_guide),
                  },
                }))
            : [];
          return send(200, {
            circle: await formatCircle(circleRow, user.id),
            guides,
            messages,
          });
        }

        if (sub === "join" && req.method === "POST") {
          await run(
            "INSERT OR IGNORE INTO circle_members(circle_id,user_id,joined_at) VALUES(?,?,?)",
            circleId,
            user.id,
            clock(),
          );
          return send(200, {
            joined: true,
            circle: await formatCircle(circleRow, user.id),
          });
        }

        if (sub === "leave" && req.method === "DELETE") {
          await run(
            "DELETE FROM circle_members WHERE circle_id=? AND user_id=?",
            circleId,
            user.id,
          );
          return send(200, { left: true });
        }

        if (sub === "guides" && !guideId && req.method === "GET") {
          if (!isMember) fail(403, "Join this Circle to view Guidance Cards.");
          const guides = (await all(
            `SELECT g.*, u.name AS author_name, u.specialty AS author_specialty, u.is_verified_guide AS author_verified
            FROM circle_guides g JOIN users u ON u.id=g.author_id
            WHERE g.circle_id=? ORDER BY g.pinned DESC, g.created DESC LIMIT 50`,
            circleId,
          )).map((g) => ({
            id: g.id,
            title: g.title,
            body: g.body,
            pinned: Boolean(g.pinned),
            created: g.created,
            author: {
              id: g.author_id,
              name: g.author_name,
              specialty: g.author_specialty,
              isVerifiedGuide: Boolean(g.author_verified),
            },
          }));
          return send(200, { guides });
        }

        if (sub === "guides" && !guideId && req.method === "POST") {
          if (!isCreator || user.role !== "specialist")
            fail(403, "Only the Circle Guide can post Guidance Cards.");
          const data = await body(req);
          const title = text(data.title, 100, "Guidance title");
          const content = text(data.body, 2000, "Guidance body");
          const pinned = data.pinned === true ? 1 : 0;
          const id = randomUUID();
          const now = clock();
          await run(
            "INSERT INTO circle_guides(id,circle_id,author_id,title,body,pinned,created) VALUES(?,?,?,?,?,?,?)",
            id,
            circleId,
            user.id,
            title,
            content,
            pinned,
            now,
          );
          return send(201, {
            guide: {
              id,
              title,
              body: content,
              pinned: Boolean(pinned),
              created: now,
              author: publicUser(user),
            },
          });
        }

        if (sub === "guides" && guideId && req.method === "PATCH") {
          if (!isCreator)
            fail(403, "Only the Circle Guide can update Guidance Cards.");
          const existing = await one(
            "SELECT * FROM circle_guides WHERE id=? AND circle_id=?",
            guideId,
            circleId,
          );
          if (!existing) fail(404, "Guidance Card not found.");
          const data = await body(req);
          const pinned =
            typeof data.pinned === "boolean"
              ? data.pinned
                ? 1
                : 0
              : existing.pinned;
          await run("UPDATE circle_guides SET pinned=? WHERE id=?", pinned, guideId);
          return send(200, { id: guideId, pinned: Boolean(pinned) });
        }

        if (sub === "guides" && guideId && req.method === "DELETE") {
          if (!isCreator)
            fail(403, "Only the Circle Guide can delete Guidance Cards.");
          await run(
            "DELETE FROM circle_guides WHERE id=? AND circle_id=?",
            guideId,
            circleId,
          );
          return send(200, { deleted: true });
        }

        if (sub === "messages" && !guideId && req.method === "GET") {
          if (!isMember) fail(403, "Join this Circle to view messages.");
          const messages = ((await all(
            `SELECT m.id, m.sender_id, m.body, m.created, u.name, u.role, u.specialty, u.is_verified_guide
            FROM circle_messages m JOIN users u ON u.id=m.sender_id
            WHERE m.circle_id=?
              AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker=? AND b.blocked=m.sender_id) OR (b.blocker=m.sender_id AND b.blocked=?))
            ORDER BY m.id DESC LIMIT 100`,
            circleId,
            user.id,
            user.id,
          )).reverse()).map((m) => ({
              id: m.id,
              senderId: m.sender_id,
              body: m.body,
              created: m.created,
              sender: {
                id: m.sender_id,
                name: m.name,
                role: m.role,
                specialty: m.specialty,
                isVerifiedGuide: Boolean(m.is_verified_guide),
              },
            }));
          return send(200, { messages });
        }

        if (sub === "messages" && !guideId && req.method === "POST") {
          if (!isMember) fail(403, "Join this Circle to post messages.");
          limit(`circleMsg:${user.id}`, 30, 60000);
          const data = await body(req);
          const message = text(data.body, 1000, "Message");
          const result = await run(
            "INSERT INTO circle_messages(circle_id,sender_id,body,created) VALUES(?,?,?,?)",
            circleId,
            user.id,
            message,
            clock(),
          );
          return send(201, { id: Number(result.lastInsertRowid) });
        }
      }

      // --- Multi-User Mood Rooms ---
      if (path === "/api/rooms" && req.method === "GET") {
        await pruneExpiredRooms();
        const rows = await all(
          `SELECT r.* FROM rooms r
          JOIN room_members rm ON rm.room_id=r.id
          WHERE rm.user_id=? AND r.expires_at>?
          ORDER BY r.created DESC LIMIT 50`,
          user.id,
          clock(),
        );
        return send(200, {
          rooms: await Promise.all(rows.map((row) => formatRoom(row, user.id))),
        });
      }

      if (path === "/api/rooms" && req.method === "POST") {
        await pruneExpiredRooms();
        limit(`roomCreate:${user.id}`, 10, 3600000);
        const data = await body(req);
        if (!Object.hasOwn(musicByMood, data.mood))
          fail(400, "Choose a mood for this room.");
        const tags = normalizeTags(data.tags);
        const isPrivate = data.isPrivate === true;
        const moodTitle =
          data.mood.charAt(0).toUpperCase() + data.mood.slice(1);
        const name =
          optionalText(data.name, 60, "Room name") ||
          (tags.length ? `${tags[0]} · ${moodTitle}` : `${moodTitle} Room`);
        const maxMembers =
          data.maxMembers === undefined
            ? 8
            : Number.isInteger(data.maxMembers) &&
                data.maxMembers >= 2 &&
                data.maxMembers <= 12
              ? data.maxMembers
              : fail(400, "Max members must be between 2 and 12.");
        const created = await createUniqueRoom({
          name,
          mood: data.mood,
          tags,
          isPrivate,
          creatorId: user.id,
          maxMembers,
        });
        return send(201, { room: await formatRoom(created, user.id) });
      }

      if (path === "/api/rooms/match" && req.method === "POST") {
        await pruneExpiredRooms();
        limit(`roomMatch:${user.id}`, 20, 3600000);
        const data = await body(req);
        if (!Object.hasOwn(musicByMood, data.mood))
          fail(400, "Choose a mood to match with a room.");
        const tags = normalizeTags(data.tags);
        const openRows = await all(
          "SELECT * FROM rooms WHERE is_private=0 AND mood=? AND expires_at>? ORDER BY created DESC",
          data.mood,
          clock(),
        );
        const candidates = [];
        for (const row of openRows) {
          const roomTagsList = parseTags(row.tags);
          const overlap = tags.filter((t) => roomTagsList.includes(t)).length;
          const memberCount = (await one(
            "SELECT COUNT(*) AS count FROM room_members WHERE room_id=?",
            row.id,
          )).count;
          const alreadyIn = Boolean(
            await one(
              "SELECT 1 FROM room_members WHERE room_id=? AND user_id=?",
              row.id,
              user.id,
            ),
          );
          candidates.push({ row, overlap, memberCount, alreadyIn });
        }

        const openMatch = candidates
          .filter((c) => !c.alreadyIn && c.memberCount < c.row.max_members)
          .sort(
            (a, b) =>
              b.overlap - a.overlap ||
              b.memberCount - a.memberCount ||
              b.row.created - a.row.created,
          )[0];

        if (openMatch) {
          await run(
            "INSERT OR IGNORE INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)",
            openMatch.row.id,
            user.id,
            clock(),
          );
          return send(200, {
            room: await formatRoom(openMatch.row, user.id),
            matched: true,
          });
        }

        const existingOwn = candidates
          .filter((c) => c.alreadyIn && (tags.length === 0 || c.overlap > 0))
          .sort((a, b) => b.overlap - a.overlap)[0];

        if (existingOwn) {
          return send(200, {
            room: await formatRoom(existingOwn.row, user.id),
            matched: true,
          });
        }

        const moodTitle =
          data.mood.charAt(0).toUpperCase() + data.mood.slice(1);
        const name = tags.length
          ? `${tags[0]} · ${moodTitle}`
          : `${moodTitle} Circle`;
        const created = await createUniqueRoom({
          name,
          mood: data.mood,
          tags,
          isPrivate: false,
          creatorId: user.id,
        });
        return send(201, {
          room: await formatRoom(created, user.id),
          matched: false,
        });
      }

      if (path === "/api/rooms/join" && req.method === "POST") {
        await pruneExpiredRooms();
        limit(`roomJoin:${user.id}`, 20, 60000);
        const data = await body(req);
        const code = text(data.code, 20, "Room code")
          .toUpperCase()
          .replace(/[\s-]/g, "");
        const room = await one(
          "SELECT * FROM rooms WHERE code=? AND expires_at>?",
          code,
          clock(),
        );
        if (!room)
          fail(404, "This room code is invalid or expired.");
        const alreadyIn = Boolean(
          await one(
            "SELECT 1 FROM room_members WHERE room_id=? AND user_id=?",
            room.id,
            user.id,
          ),
        );
        if (!alreadyIn) {
          const memberCount = (await one(
            "SELECT COUNT(*) AS count FROM room_members WHERE room_id=?",
            room.id,
          )).count;
          if (memberCount >= room.max_members)
            fail(409, "This room is currently full.");
          await run(
            "INSERT INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)",
            room.id,
            user.id,
            clock(),
          );
        }
        return send(200, { room: await formatRoom(room, user.id) });
      }

      const roomMatch = path.match(
        /^\/api\/rooms\/([a-f0-9-]{36})(?:\/(leave|messages))?$/,
      );
      if (roomMatch) {
        await pruneExpiredRooms();
        const [, roomId, sub] = roomMatch;
        const roomRow = await one(
          "SELECT * FROM rooms WHERE id=? AND expires_at>?",
          roomId,
          clock(),
        );
        if (!roomRow) fail(404, "Room not found or expired.");
        const isMember = Boolean(
          await one(
            "SELECT 1 FROM room_members WHERE room_id=? AND user_id=?",
            roomId,
            user.id,
          ),
        );

        if (!sub && req.method === "GET") {
          if (!isMember) fail(403, "Join this room first.");
          return send(200, { room: await formatRoom(roomRow, user.id) });
        }

        if (sub === "leave" && req.method === "DELETE") {
          await run(
            "DELETE FROM room_members WHERE room_id=? AND user_id=?",
            roomId,
            user.id,
          );
          const remaining = (await one(
            "SELECT COUNT(*) AS count FROM room_members WHERE room_id=?",
            roomId,
          )).count;
          let deleted = false;
          if (remaining === 0) {
            await run("DELETE FROM rooms WHERE id=?", roomId);
            deleted = true;
          }
          return send(200, { left: true, deleted });
        }

        if (sub === "messages" && req.method === "GET") {
          if (!isMember) fail(403, "Join this room to view messages.");
          const messages = ((await all(
            `SELECT m.id, m.sender_id, m.body, m.created, u.name, u.role, u.specialty, u.is_verified_guide
            FROM room_messages m JOIN users u ON u.id=m.sender_id
            WHERE m.room_id=?
              AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker=? AND b.blocked=m.sender_id) OR (b.blocker=m.sender_id AND b.blocked=?))
            ORDER BY m.id DESC LIMIT 100`,
            roomId,
            user.id,
            user.id,
          )).reverse()).map((m) => ({
              id: m.id,
              senderId: m.sender_id,
              body: m.body,
              created: m.created,
              sender: {
                id: m.sender_id,
                name: m.name,
                role: m.role,
                specialty: m.specialty,
                isVerifiedGuide: Boolean(m.is_verified_guide),
              },
            }));
          return send(200, { messages });
        }

        if (sub === "messages" && req.method === "POST") {
          if (!isMember) fail(403, "Join this room to send messages.");
          limit(`roomMsg:${user.id}`, 30, 60000);
          const data = await body(req);
          const message = text(data.body, 1000, "Message");
          const result = await run(
            "INSERT INTO room_messages(room_id,sender_id,body,created) VALUES(?,?,?,?)",
            roomId,
            user.id,
            message,
            clock(),
          );
          return send(201, { id: Number(result.lastInsertRowid) });
        }
      }

      fail(404, "Not found.");
    } catch (error) {
      if (!res.headersSent)
        send(error.status || 500, {
          error: error.status
            ? error.message
            : "The service could not complete this request. Please try again.",
        });
      else res.end();
    }
  });

  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  server.on("close", () => void db.close());
  return { server, db, ready };
}
