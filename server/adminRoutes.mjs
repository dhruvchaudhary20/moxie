import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { roleIds } from "../shared/community.mjs";
import { isSyntheticEmail } from "../shared/validation.mjs";

const ADMIN_SESSION_TTL_MS = 12 * 3600000;
const ADMIN_DIR = fileURLToPath(new URL("./admin/", import.meta.url));
const sha256 = (value) => createHash("sha256").update(String(value)).digest("hex");

function safeEqualText(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const ha = Buffer.from(sha256(a), "hex");
  const hb = Buffer.from(sha256(b), "hex");
  return ha.length === hb.length && timingSafeEqual(ha, hb);
}

const ADMIN_TABLES = {
  users: {
    sql: "SELECT id, email, phone, name, role, specialty, verification_status, is_verified_guide, email_verified, phone_verified, dob, gender, notifications_silent, created FROM users ORDER BY created DESC LIMIT 200",
  },
  guide_applications: {
    sql: "SELECT id, user_id, full_name, specialty, license_number, doc_name, doc_mime, status, admin_note, submitted_at, reviewed_at FROM guide_applications ORDER BY submitted_at DESC LIMIT 200",
  },
  circles: {
    sql: "SELECT id, creator_id, title, mood_tag, created FROM circles ORDER BY created DESC LIMIT 200",
  },
  circle_guides: {
    sql: "SELECT id, circle_id, author_id, kind, title, pinned, created FROM circle_guides ORDER BY created DESC LIMIT 200",
  },
  circle_messages: {
    sql: "SELECT id, circle_id, sender_id, body, created FROM circle_messages ORDER BY id DESC LIMIT 200",
  },
  rooms: {
    sql: "SELECT id, code, name, mood, tags, is_private, max_members, expires_at, created FROM rooms ORDER BY created DESC LIMIT 200",
  },
  room_messages: {
    sql: "SELECT id, room_id, sender_id, body, created FROM room_messages ORDER BY id DESC LIMIT 200",
  },
  connections: {
    sql: "SELECT id, sender, recipient, status, created FROM connections ORDER BY created DESC LIMIT 200",
  },
  messages: {
    sql: "SELECT id, connection_id, sender, encrypted, length(body) AS body_bytes, created FROM messages ORDER BY id DESC LIMIT 200",
  },
  reports: {
    sql: "SELECT id, reporter, reported, reason, created FROM reports ORDER BY created DESC LIMIT 200",
  },
  notifications: {
    sql: "SELECT id, user_id, kind, title, is_read, created FROM notifications ORDER BY created DESC LIMIT 200",
  },
  support_tickets: {
    sql: "SELECT id, user_id, category, subject, body, status, admin_reply, created, updated_at FROM support_tickets ORDER BY updated_at DESC LIMIT 200",
  },
  admin_audit_logs: {
    sql: "SELECT id, admin_email, action, target_type, target_id, detail, created FROM admin_audit_logs ORDER BY created DESC LIMIT 200",
  },
};

const STATIC_ASSETS = new Map([
  ["/admin", { file: "index.html", type: "text/html; charset=utf-8" }],
  ["/admin/", { file: "index.html", type: "text/html; charset=utf-8" }],
  ["/admin/admin.css", { file: "admin.css", type: "text/css; charset=utf-8" }],
  ["/admin/admin.js", { file: "admin.js", type: "application/javascript; charset=utf-8" }],
  ["/admin/logo.png", { file: "logo.png", type: "image/png" }],
]);

export function createAdminHandler({
  db,
  clock,
  fail,
  limit,
  readJson,
  notifyUser,
  adminEmail = process.env.ADMIN_EMAIL,
  adminPassword = process.env.ADMIN_PASSWORD,
}) {
  const one = (sql, ...args) => db.one(sql, ...args);
  const all = (sql, ...args) => db.all(sql, ...args);
  const run = (sql, ...args) => db.run(sql, ...args);

  const configured = () =>
    Boolean(adminEmail && String(adminEmail).trim() && adminPassword && String(adminPassword).length >= 6);

  const checkCreds = (email, password) => {
    if (!configured())
      fail(
        503,
        "Admin console is not configured. Set ADMIN_EMAIL and ADMIN_PASSWORD on the server.",
      );
    const okEmail = safeEqualText(
      String(email || "").trim().toLowerCase(),
      String(adminEmail).trim().toLowerCase(),
    );
    const okPass = safeEqualText(String(password || ""), String(adminPassword));
    return okEmail && okPass;
  };

  const requireHeavyConfirm = (data) => {
    if (data?.confirmPhrase !== "CONFIRM") {
      fail(400, "Type CONFIRM to complete the second confirmation step.");
    }
    if (!checkCreds(data?.adminEmail, data?.adminPassword)) {
      fail(403, "Admin ID and password re-verification failed.");
    }
  };

  const audit = async (actor, action, targetType, targetId, detail) => {
    await run(
      "INSERT INTO admin_audit_logs(id,admin_email,action,target_type,target_id,detail,created) VALUES(?,?,?,?,?,?,?)",
      randomUUID(),
      actor,
      action,
      targetType,
      String(targetId || ""),
      String(detail || "").slice(0, 500),
      clock(),
    );
  };

  return async function handleAdmin(req, res, url, send, ip) {
    const path = url.pathname;

    // Serve static Admin Dashboard files cleanly
    if (STATIC_ASSETS.has(path) && req.method === "GET") {
      const asset = STATIC_ASSETS.get(path);
      try {
        const content = readFileSync(`${ADMIN_DIR}${asset.file}`);
        res.setHeader("Content-Type", asset.type);
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Frame-Options", "DENY");
        res.setHeader(
          "Content-Security-Policy",
          "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'self';",
        );
        res.writeHead(200);
        res.end(content);
        return true;
      } catch {
        fail(404, "Admin asset missing.");
      }
    }

    if (!path.startsWith("/api/admin/")) return false;

    if (path === "/api/admin/status" && req.method === "GET") {
      send(200, { configured: configured(), storage: db.kind });
      return true;
    }

    if (path === "/api/admin/login" && req.method === "POST") {
      limit(`adminLogin:${ip}`, 12, 900000);
      const data = await readJson(req);
      if (!checkCreds(data.email, data.password))
        fail(401, "Invalid admin ID or password.");
      const token = randomBytes(32).toString("hex");
      const now = clock();
      await run("DELETE FROM admin_sessions WHERE session_until<=?", now);
      await run(
        "INSERT INTO admin_sessions(token_hash,admin_email,session_until,created) VALUES(?,?,?,?)",
        sha256(token),
        String(adminEmail).trim().toLowerCase(),
        now + ADMIN_SESSION_TTL_MS,
        now,
      );
      await audit(
        String(adminEmail).trim().toLowerCase(),
        "admin_login",
        "session",
        "admin",
        `Signed in from ${ip}`,
      );
      send(200, {
        token,
        admin: { email: String(adminEmail).trim().toLowerCase() },
      });
      return true;
    }

    // Authenticated admin routes
    const auth = req.headers.authorization;
    const tokenStr =
      typeof auth === "string" && /^Bearer [a-f0-9]{64}$/.test(auth)
        ? auth.slice(7)
        : null;
    const session =
      tokenStr &&
      (await one(
        "SELECT admin_email FROM admin_sessions WHERE token_hash=? AND session_until>?",
        sha256(tokenStr),
        clock(),
      ));
    if (!session) fail(401, "Admin sign-in required.");
    const actor = session.admin_email;
    limit(`admin:${actor}`, 240, 60000);

    if (path === "/api/admin/logout" && req.method === "POST") {
      await run("DELETE FROM admin_sessions WHERE token_hash=?", sha256(tokenStr));
      send(200, { loggedOut: true });
      return true;
    }

    if (path === "/api/admin/overview" && req.method === "GET") {
      const [
        usersCount,
        pendingGuides,
        verifiedGuides,
        circlesCount,
        roomsCount,
        connectionsCount,
        peerMsgCount,
        circleMsgCount,
        roomMsgCount,
        openTickets,
        reportsCount,
      ] = await Promise.all([
        one("SELECT COUNT(*) AS c FROM users"),
        one("SELECT COUNT(*) AS c FROM guide_applications WHERE status='pending'"),
        one("SELECT COUNT(*) AS c FROM users WHERE verification_status='verified'"),
        one("SELECT COUNT(*) AS c FROM circles"),
        one("SELECT COUNT(*) AS c FROM rooms WHERE expires_at>?", clock()),
        one("SELECT COUNT(*) AS c FROM connections"),
        one("SELECT COUNT(*) AS c FROM messages"),
        one("SELECT COUNT(*) AS c FROM circle_messages"),
        one("SELECT COUNT(*) AS c FROM room_messages"),
        one("SELECT COUNT(*) AS c FROM support_tickets WHERE status='open'"),
        one("SELECT COUNT(*) AS c FROM reports"),
      ]);
      const logs = await all(
        "SELECT * FROM admin_audit_logs ORDER BY created DESC LIMIT 20",
      );
      send(200, {
        storage: db.kind,
        admin: { email: actor },
        counts: {
          users: usersCount.c,
          pendingGuides: pendingGuides.c,
          verifiedGuides: verifiedGuides.c,
          circles: circlesCount.c,
          rooms: roomsCount.c,
          connections: connectionsCount.c,
          messages: peerMsgCount.c + circleMsgCount.c + roomMsgCount.c,
          peerMessages: peerMsgCount.c,
          circleMessages: circleMsgCount.c,
          roomMessages: roomMsgCount.c,
          openTickets: openTickets.c,
          reports: reportsCount.c,
        },
        recentLogs: logs,
      });
      return true;
    }

    if (path === "/api/admin/guides" && req.method === "GET") {
      const status = url.searchParams.get("status");
      const rows =
        status && ["pending", "verified", "rejected"].includes(status)
          ? await all(
              `SELECT ga.id, ga.user_id, ga.full_name, ga.specialty, ga.license_number, ga.bio,
                      ga.doc_name, ga.doc_mime, ga.status, ga.admin_note, ga.submitted_at, ga.reviewed_at,
                      u.email, u.phone, u.name AS display_name
               FROM guide_applications ga JOIN users u ON u.id=ga.user_id
               WHERE ga.status=? ORDER BY ga.submitted_at DESC LIMIT 200`,
              status,
            )
          : await all(
              `SELECT ga.id, ga.user_id, ga.full_name, ga.specialty, ga.license_number, ga.bio,
                      ga.doc_name, ga.doc_mime, ga.status, ga.admin_note, ga.submitted_at, ga.reviewed_at,
                      u.email, u.phone, u.name AS display_name
               FROM guide_applications ga JOIN users u ON u.id=ga.user_id
               ORDER BY CASE ga.status WHEN 'pending' THEN 0 WHEN 'rejected' THEN 1 ELSE 2 END, ga.submitted_at DESC LIMIT 200`,
            );
      send(200, {
        applications: rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          fullName: r.full_name,
          displayName: r.display_name,
          email: isSyntheticEmail(r.email) ? null : r.email,
          phone: r.phone || null,
          specialty: r.specialty,
          licenseNumber: r.license_number,
          bio: r.bio,
          docName: r.doc_name,
          docMime: r.doc_mime,
          status: r.status,
          adminNote: r.admin_note,
          submittedAt: r.submitted_at,
          reviewedAt: r.reviewed_at,
        })),
      });
      return true;
    }

    const docMatch = path.match(/^\/api\/admin\/guides\/([a-f0-9-]{36})\/doc$/);
    if (docMatch && req.method === "GET") {
      const appRow = await one(
        "SELECT doc_name, doc_mime, doc_data FROM guide_applications WHERE user_id=?",
        docMatch[1],
      );
      if (!appRow || !appRow.doc_data) fail(404, "Credential document not found.");
      const dataStr = String(appRow.doc_data);
      const comma = dataStr.indexOf(",");
      const b64 = comma >= 0 ? dataStr.slice(comma + 1) : dataStr;
      const buf = Buffer.from(b64, "base64");
      res.setHeader("Content-Type", appRow.doc_mime || "application/octet-stream");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${String(appRow.doc_name || "credential").replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
      );
      res.writeHead(200);
      res.end(buf);
      return true;
    }

    const reviewMatch = path.match(/^\/api\/admin\/guides\/([a-f0-9-]{36})\/review$/);
    if (reviewMatch && req.method === "POST") {
      const data = await readJson(req);
      const decision = data.decision;
      if (decision !== "verified" && decision !== "rejected")
        fail(400, "Decision must be 'verified' or 'rejected'.");
      requireHeavyConfirm(data);
      const userId = reviewMatch[1];
      const appRow = await one(
        "SELECT * FROM guide_applications WHERE user_id=?",
        userId,
      );
      if (!appRow) fail(404, "Guide application not found.");
      const note =
        typeof data.note === "string" ? data.note.trim().slice(0, 400) : "";
      const now = clock();
      await run(
        "UPDATE guide_applications SET status=?, admin_note=?, reviewed_at=? WHERE user_id=?",
        decision,
        note || null,
        now,
        userId,
      );
      await run(
        "UPDATE users SET verification_status=?, is_verified_guide=?, verification_note=?, verified_at=? WHERE id=?",
        decision,
        decision === "verified" ? 1 : 0,
        note || null,
        decision === "verified" ? now : null,
        userId,
      );
      await notifyUser(userId, {
        kind: "guide_review",
        title:
          decision === "verified"
            ? "You are now a verified Guide!"
            : "Guide application update",
        body:
          decision === "verified"
            ? "Your credentials were approved. You can now host Circles and share Guidance, videos, and pictures."
            : note || "Your application needs updates before approval. Contact support for details.",
        refType: "guide",
        refId: userId,
      });
      await audit(
        actor,
        `guide_${decision}`,
        "user",
        userId,
        `${appRow.full_name} (${appRow.license_number}) ${note ? `— ${note}` : ""}`,
      );
      send(200, { ok: true, status: decision });
      return true;
    }

    if (path === "/api/admin/users" && req.method === "GET") {
      const q = (url.searchParams.get("q") || "").trim().toLowerCase();
      const rows = q
        ? await all(
            "SELECT * FROM users WHERE lower(name) LIKE ? OR lower(email) LIKE ? OR lower(coalesce(phone,'')) LIKE ? ORDER BY created DESC LIMIT 200",
            `%${q}%`,
            `%${q}%`,
            `%${q}%`,
          )
        : await all("SELECT * FROM users ORDER BY created DESC LIMIT 200");
      send(200, {
        users: rows.map((u) => ({
          id: u.id,
          name: u.name,
          email: isSyntheticEmail(u.email) ? null : u.email,
          phone: u.phone || null,
          role: u.role,
          specialty: u.specialty || null,
          bio: u.bio || null,
          verificationStatus: u.verification_status || "none",
          isVerifiedGuide: Boolean(u.is_verified_guide),
          emailVerified: Boolean(u.email_verified),
          phoneVerified: Boolean(u.phone_verified),
          dob: u.dob || null,
          gender: u.gender || null,
          licenseNumber: u.license_number || null,
          created: u.created,
        })),
      });
      return true;
    }

    const userModMatch = path.match(/^\/api\/admin\/users\/([a-f0-9-]{36})$/);
    if (userModMatch && req.method === "PATCH") {
      const data = await readJson(req);
      requireHeavyConfirm(data);
      const userId = userModMatch[1];
      const existing = await one("SELECT * FROM users WHERE id=?", userId);
      if (!existing) fail(404, "User not found.");
      const nextName =
        typeof data.name === "string" && data.name.trim()
          ? data.name.trim().slice(0, 30)
          : existing.name;
      const nextRole =
        typeof data.role === "string" && roleIds.includes(data.role)
          ? data.role
          : existing.role;
      const nextStatus =
        typeof data.verificationStatus === "string" &&
        ["none", "pending", "verified", "rejected"].includes(
          data.verificationStatus,
        )
          ? data.verificationStatus
          : existing.verification_status;
      const nextVerifiedGuide =
        nextRole === "specialist" && nextStatus === "verified" ? 1 : 0;
      const nextEmailVer =
        typeof data.emailVerified === "boolean"
          ? data.emailVerified
            ? 1
            : 0
          : existing.email_verified;
      const nextPhoneVer =
        typeof data.phoneVerified === "boolean"
          ? data.phoneVerified
            ? 1
            : 0
          : existing.phone_verified;
      await run(
        "UPDATE users SET name=?, role=?, verification_status=?, is_verified_guide=?, email_verified=?, phone_verified=? WHERE id=?",
        nextName,
        nextRole,
        nextStatus,
        nextVerifiedGuide,
        nextEmailVer,
        nextPhoneVer,
        userId,
      );
      await audit(
        actor,
        "user_update",
        "user",
        userId,
        `name=${nextName}, role=${nextRole}, guideStatus=${nextStatus}`,
      );
      send(200, { ok: true });
      return true;
    }

    if (userModMatch && req.method === "DELETE") {
      const data = await readJson(req);
      requireHeavyConfirm(data);
      const userId = userModMatch[1];
      const existing = await one("SELECT name FROM users WHERE id=?", userId);
      if (!existing) fail(404, "User not found.");
      await run("DELETE FROM users WHERE id=?", userId);
      await run(
        "DELETE FROM rooms WHERE NOT EXISTS(SELECT 1 FROM room_members rm WHERE rm.room_id=rooms.id)",
      );
      await audit(actor, "user_delete", "user", userId, `Deleted ${existing.name}`);
      send(200, { deleted: true });
      return true;
    }

    if (path === "/api/admin/chats" && req.method === "GET") {
      const circles = await all(
        "SELECT c.id, c.title, c.mood_tag, (SELECT COUNT(*) FROM circle_messages cm WHERE cm.circle_id=c.id) AS message_count FROM circles c ORDER BY c.created DESC LIMIT 100",
      );
      const circleMsgs = await all(
        `SELECT m.id, m.circle_id, m.body, m.created, c.title AS circle_title, u.name AS sender_name
         FROM circle_messages m JOIN circles c ON c.id=m.circle_id JOIN users u ON u.id=m.sender_id
         ORDER BY m.id DESC LIMIT 60`,
      );
      const rooms = await all(
        "SELECT r.id, r.code, r.name, r.mood, r.is_private, (SELECT COUNT(*) FROM room_messages rm WHERE rm.room_id=r.id) AS message_count FROM rooms r ORDER BY r.created DESC LIMIT 100",
      );
      const roomMsgs = await all(
        `SELECT m.id, m.room_id, m.body, m.created, r.code, r.name AS room_name, u.name AS sender_name
         FROM room_messages m JOIN rooms r ON r.id=m.room_id JOIN users u ON u.id=m.sender_id
         ORDER BY m.id DESC LIMIT 60`,
      );
      const peerThreads = await all(
        `SELECT c.id, c.status, c.created, s.name AS sender_name, r.name AS recipient_name,
                (SELECT COUNT(*) FROM messages m WHERE m.connection_id=c.id) AS message_count,
                (SELECT COUNT(*) FROM messages m WHERE m.connection_id=c.id AND m.encrypted=1) AS encrypted_count
         FROM connections c
         JOIN users s ON s.id=c.sender
         JOIN users r ON r.id=c.recipient
         ORDER BY c.created DESC LIMIT 100`,
      );
      send(200, { circles, circleMsgs, rooms, roomMsgs, peerThreads });
      return true;
    }

    if (path === "/api/admin/chats/clear" && req.method === "POST") {
      const data = await readJson(req);
      requireHeavyConfirm(data);
      const scope = data.scope;
      const targetId = data.targetId;
      let cleared = 0;
      if (scope === "all") {
        const a = await run("DELETE FROM messages");
        const b = await run("DELETE FROM room_messages");
        const c = await run("DELETE FROM circle_messages");
        cleared = a.changes + b.changes + c.changes;
      } else if (scope === "circles") {
        cleared = (await run("DELETE FROM circle_messages")).changes;
      } else if (scope === "rooms") {
        cleared = (await run("DELETE FROM room_messages")).changes;
      } else if (scope === "peers") {
        cleared = (await run("DELETE FROM messages")).changes;
      } else if (scope === "circle" && targetId) {
        cleared = (
          await run("DELETE FROM circle_messages WHERE circle_id=?", targetId)
        ).changes;
      } else if (scope === "room" && targetId) {
        cleared = (
          await run("DELETE FROM room_messages WHERE room_id=?", targetId)
        ).changes;
      } else if (scope === "connection" && targetId) {
        cleared = (
          await run("DELETE FROM messages WHERE connection_id=?", targetId)
        ).changes;
      } else {
        fail(400, "Choose a valid chat clear scope.");
      }
      await audit(
        actor,
        "chats_clear",
        scope,
        targetId || "all",
        `Removed ${cleared} messages`,
      );
      send(200, { ok: true, cleared });
      return true;
    }

    if (path === "/api/admin/tickets" && req.method === "GET") {
      const tickets = await all(
        `SELECT t.*, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
         FROM support_tickets t JOIN users u ON u.id=t.user_id
         ORDER BY CASE t.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, t.updated_at DESC LIMIT 200`,
      );
      send(200, {
        tickets: tickets.map((t) => ({
          id: t.id,
          userId: t.user_id,
          userName: t.user_name,
          userEmail: isSyntheticEmail(t.user_email) ? null : t.user_email,
          userPhone: t.user_phone || null,
          category: t.category,
          subject: t.subject,
          body: t.body,
          status: t.status,
          adminReply: t.admin_reply,
          created: t.created,
          updatedAt: t.updated_at,
        })),
      });
      return true;
    }

    const ticketMatch = path.match(/^\/api\/admin\/tickets\/([a-f0-9-]{36})\/reply$/);
    if (ticketMatch && req.method === "POST") {
      const data = await readJson(req);
      const id = ticketMatch[1];
      const ticket = await one("SELECT * FROM support_tickets WHERE id=?", id);
      if (!ticket) fail(404, "Ticket not found.");
      const reply =
        typeof data.reply === "string" ? data.reply.trim().slice(0, 2000) : "";
      const nextStatus = ["open", "in_progress", "resolved", "closed"].includes(
        data.status,
      )
        ? data.status
        : "resolved";
      if (!reply) fail(400, "Enter a reply message.");
      await run(
        "UPDATE support_tickets SET admin_reply=?, status=?, updated_at=? WHERE id=?",
        reply,
        nextStatus,
        clock(),
        id,
      );
      await notifyUser(ticket.user_id, {
        kind: "support_reply",
        title: `Support reply: ${ticket.subject}`,
        body: reply.slice(0, 180),
        refType: "ticket",
        refId: id,
      });
      await audit(actor, "ticket_reply", "ticket", id, `status=${nextStatus}`);
      send(200, { ok: true, status: nextStatus });
      return true;
    }

    const dbMatch = path.match(/^\/api\/admin\/db\/([a-z_]+)$/);
    if (dbMatch && req.method === "GET") {
      const table = dbMatch[1];
      if (!Object.hasOwn(ADMIN_TABLES, table))
        fail(404, "Table not available.");
      const rows = await all(ADMIN_TABLES[table].sql);
      send(200, {
        table,
        availableTables: Object.keys(ADMIN_TABLES),
        rows,
      });
      return true;
    }

    fail(404, "Admin endpoint not found.");
  };
}
