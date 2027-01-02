import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
} from "node:crypto";
import { roleIds } from "../shared/community.mjs";
import {
  computeAgeFromDob as fallbackComputeAge,
  genderOptions,
  isSyntheticEmail,
  normalizePhoneE164,
  passwordValidationError,
} from "../shared/validation.mjs";

const ADMIN_SESSION_TTL_MS = 12 * 3600000;
const OTP_TTL_MS = 15 * 60000;
const ADMIN_DIR = fileURLToPath(new URL("./admin/", import.meta.url));
const sha256 = (value) => createHash("sha256").update(String(value)).digest("hex");

const ADMIN_TABLES = {
  admins: {
    sql: "SELECT id, username, email, dob, gender, email_verified, is_bootstrap, must_create_admin, created, last_login_at FROM admins ORDER BY created DESC LIMIT 100",
  },
  users: {
    sql: "SELECT id, email, phone, name, role, specialty, verification_status, is_verified_guide, email_verified, phone_verified, dob, gender, notifications_silent, created FROM users ORDER BY created DESC LIMIT 200",
  },
  guide_applications: {
    sql: "SELECT id, user_id, full_name, specialty, license_number, doc_name, doc_mime, status, admin_note, submitted_at, reviewed_at FROM guide_applications ORDER BY submitted_at DESC LIMIT 200",
  },
  guide_messages: {
    sql: "SELECT id, application_id, user_id, sender_role, sender_name, body, attachment_name, attachment_mime, created FROM guide_messages ORDER BY created DESC LIMIT 200",
  },
  admin_notifications: {
    sql: "SELECT id, kind, title, body, link_tab, is_read, created FROM admin_notifications ORDER BY created DESC LIMIT 200",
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

const DEFAULT_OWNER_HASH = "51df3299850c2fbb9e0bb9d709724e1abb67c43aad3600ef9ed72360979ff532";

const isOwnerAdmin = (a) => {
  const email = String(a?.email || "").trim().toLowerCase();
  if (!email) return false;
  const expected = process.env.OWNER_ADMIN_EMAIL
    ? sha256(process.env.OWNER_ADMIN_EMAIL.trim().toLowerCase())
    : DEFAULT_OWNER_HASH;
  return sha256(email) === expected;
};

const sanitizeAdmin = (a, computeAge = fallbackComputeAge) => ({
  id: a.id,
  username: a.username,
  email: a.email || null,
  phone: a.phone || null,
  dob: a.dob || null,
  age: a.dob ? computeAge(a.dob) : null,
  gender: a.gender || "prefer_not_to_say",
  avatarUrl: a.avatar_url || null,
  notificationsSilent: Boolean(a.notifications_silent),
  emailVerified: Boolean(a.email_verified),
  phoneVerified: Boolean(a.phone_verified),
  isBootstrap: Boolean(a.is_bootstrap),
  mustCreateAdmin: Boolean(a.must_create_admin),
  mustChangePassword: Boolean(a.must_change_password),
  canAddAdmins: isOwnerAdmin(a),
  created: a.created,
  lastLoginAt: a.last_login_at || null,
});

const normalizeAdminUsername = (raw) => {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(trimmed)) return null;
  return trimmed;
};

export function createAdminHandler({
  db,
  clock,
  fail,
  limit,
  readJson,
  notifyUser,
  notifyAdmins,
  validateAvatarUrl,
  validateAttachmentUpload,
  computeAgeFromDob = fallbackComputeAge,
  hashPassword,
  verifyPassword,
  sendEmail,
  sendSms,
}) {
  const one = (sql, ...args) => db.one(sql, ...args);
  const all = (sql, ...args) => db.all(sql, ...args);
  const run = (sql, ...args) => db.run(sql, ...args);

  const findAdmin = async (identifier) => {
    const raw = String(identifier || "").trim();
    if (!raw) return null;
    if (raw.includes("@")) {
      return await one("SELECT * FROM admins WHERE lower(email)=?", raw.toLowerCase());
    }
    return await one("SELECT * FROM admins WHERE lower(username)=?", raw.toLowerCase());
  };

  const requireHeavyConfirm = (activeAdmin, data) => {
    if (data?.confirmPhrase !== "CONFIRM") {
      fail(400, "Type CONFIRM to complete the second confirmation step.");
    }
    const idInput = String(data?.adminUsername || data?.adminEmail || "").trim().toLowerCase();
    const matchUsername = activeAdmin.username.toLowerCase() === idInput;
    const matchEmail = activeAdmin.email && activeAdmin.email.toLowerCase() === idInput;
    if (!matchUsername && !matchEmail) {
      fail(403, "Re-entered Admin username did not match your session.");
    }
    if (!verifyPassword(String(data?.adminPassword || ""), activeAdmin.password_hash)) {
      fail(403, "Admin password re-verification failed.");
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

    if (STATIC_ASSETS.has(path) && (req.method === "GET" || req.method === "HEAD")) {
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
        res.end(req.method === "HEAD" ? undefined : content);
        return true;
      } catch {
        fail(404, "Admin asset missing.");
      }
    }

    if (!path.startsWith("/api/admin/")) return false;

    if (path === "/api/admin/status" && req.method === "GET") {
      const bootstrapLeft = await one(
        "SELECT 1 FROM admins WHERE is_bootstrap=1 LIMIT 1",
      );
      send(200, {
        configured: true,
        needsFirstAdminSetup: Boolean(bootstrapLeft),
        storage: db.kind,
      });
      return true;
    }

    if (path === "/api/admin/login" && req.method === "POST") {
      limit(`adminLogin:${ip}`, 15, 900000);
      const data = await readJson(req);
      const identifier = data.username ?? data.email;
      const adminRow = await findAdmin(identifier);
      if (!adminRow || !verifyPassword(String(data.password || ""), adminRow.password_hash)) {
        fail(401, "Invalid admin username or password.");
      }
      const token = randomBytes(32).toString("hex");
      const now = clock();
      await run("DELETE FROM admin_sessions WHERE session_until<=?", now);
      await run(
        "INSERT INTO admin_sessions(token_hash,admin_email,session_until,created) VALUES(?,?,?,?)",
        sha256(token),
        adminRow.username,
        now + ADMIN_SESSION_TTL_MS,
        now,
      );
      await run("UPDATE admins SET last_login_at=? WHERE id=?", now, adminRow.id);
      await audit(
        adminRow.username,
        "admin_login",
        "session",
        adminRow.username,
        `Signed in from ${ip}`,
      );
      send(200, { token, admin: sanitizeAdmin(adminRow) });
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
    const activeAdmin =
      session &&
      (await one(
        "SELECT * FROM admins WHERE lower(username)=?",
        String(session.admin_email).toLowerCase(),
      ));
    if (!activeAdmin) fail(401, "Admin sign-in required.");
    const actor = activeAdmin.username;
    limit(`admin:${actor}`, 240, 60000);

    if (path === "/api/admin/logout" && req.method === "POST") {
      await run("DELETE FROM admin_sessions WHERE token_hash=?", sha256(tokenStr));
      send(200, { loggedOut: true });
      return true;
    }

    if (path === "/api/admin/me" && req.method === "GET") {
      send(200, { admin: sanitizeAdmin(activeAdmin, computeAgeFromDob) });
      return true;
    }

    if (path === "/api/admin/me" && req.method === "PATCH") {
      const data = await readJson(req, 1_200_000);
      let nextDob = activeAdmin.dob || null;
      if (data.dob !== undefined) {
        if (data.dob === null || data.dob === "") {
          nextDob = null;
        } else {
          const cleanDob = String(data.dob).trim();
          if (computeAgeFromDob(cleanDob) === null) {
            fail(400, "Choose a valid date of birth (age 13–120).");
          }
          nextDob = cleanDob;
        }
      }
      let nextGender = activeAdmin.gender || "prefer_not_to_say";
      if (data.gender !== undefined) {
        const g = String(data.gender || "").trim();
        if (!genderOptions.some((o) => o.id === g)) {
          fail(400, "Choose a valid gender option.");
        }
        nextGender = g;
      }
      const nextAvatar =
        validateAvatarUrl && data.avatarUrl !== undefined
          ? validateAvatarUrl(data.avatarUrl)
          : data.avatarUrl === undefined
            ? activeAdmin.avatar_url || null
            : null;
      const nextSilent =
        typeof data.notificationsSilent === "boolean"
          ? data.notificationsSilent
            ? 1
            : 0
          : activeAdmin.notifications_silent
            ? 1
            : 0;
      await run(
        "UPDATE admins SET dob=?, gender=?, avatar_url=?, notifications_silent=? WHERE id=?",
        nextDob,
        nextGender,
        nextAvatar,
        nextSilent,
        activeAdmin.id,
      );
      const updated = await one("SELECT * FROM admins WHERE id=?", activeAdmin.id);
      send(200, { admin: sanitizeAdmin(updated, computeAgeFromDob) });
      return true;
    }

    // Admin Notifications Bell & Feed
    if (path === "/api/admin/notifications" && req.method === "GET") {
      const rows = await all(
        "SELECT * FROM admin_notifications ORDER BY created DESC LIMIT 80",
      );
      const unread = (
        await one("SELECT COUNT(*) AS c FROM admin_notifications WHERE is_read=0")
      ).c;
      send(200, {
        unreadCount: unread,
        silent: Boolean(activeAdmin.notifications_silent),
        notifications: rows.map((n) => ({
          id: n.id,
          kind: n.kind,
          title: n.title,
          body: n.body,
          linkTab: n.link_tab || "overview",
          refId: n.ref_id || null,
          isRead: Boolean(n.is_read),
          created: n.created,
        })),
      });
      return true;
    }

    if (path === "/api/admin/notifications/read" && req.method === "POST") {
      const data = await readJson(req);
      if (data.all === true) {
        await run("UPDATE admin_notifications SET is_read=1");
      } else if (typeof data.id === "string" && data.id) {
        await run("UPDATE admin_notifications SET is_read=1 WHERE id=?", data.id);
      }
      send(200, { ok: true });
      return true;
    }

    if (path === "/api/admin/notifications" && req.method === "DELETE") {
      await run("DELETE FROM admin_notifications");
      send(200, { cleared: true });
      return true;
    }

    // Mandatory first-time replacement of bootstrap ADMIN_USER / ADMIN_PASS
    if (path === "/api/admin/setup-first" && req.method === "POST") {
      if (!activeAdmin.must_create_admin) {
        fail(400, "First-time admin setup is already complete.");
      }
      const data = await readJson(req);
      const username = normalizeAdminUsername(data.username);
      if (!username || username.toUpperCase() === "ADMIN_USER") {
        fail(400, "Choose a real username (3–32 chars, not ADMIN_USER).");
      }
      const pErr = passwordValidationError(data.password);
      if (pErr) fail(400, pErr);
      const email =
        typeof data.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())
          ? data.email.trim().toLowerCase()
          : null;
      if (!email) fail(400, "Enter a valid admin email address.");
      const phone = data.phone ? normalizePhoneE164(data.phone) : null;

      const newId = randomUUID();
      const now = clock();
      await run(
        "INSERT INTO admins(id,username,password_hash,email,phone,email_verified,phone_verified,is_bootstrap,must_create_admin,must_change_password,created,last_login_at) VALUES(?,?,?,?,?,0,0,0,0,0,?,?)",
        newId,
        username,
        hashPassword(data.password),
        email,
        phone,
        now,
        now,
      );
      // Disable & remove bootstrap ADMIN_USER permanently once real admin exists!
      await run("DELETE FROM admins WHERE is_bootstrap=1");
      await run(
        "UPDATE admin_sessions SET admin_email=? WHERE token_hash=?",
        username,
        sha256(tokenStr),
      );
      await audit(
        username,
        "admin_bootstrap_replaced",
        "admin",
        newId,
        "Replaced default ADMIN_USER with real admin account.",
      );
      const createdAdmin = await one("SELECT * FROM admins WHERE id=?", newId);
      send(201, { admin: sanitizeAdmin(createdAdmin) });
      return true;
    }

    // Mandatory password change on first login for newly added admins
    if (path === "/api/admin/change-password" && req.method === "POST") {
      const data = await readJson(req);
      const pErr = passwordValidationError(data.newPassword);
      if (pErr) fail(400, pErr);
      const defaultPass = process.env.ADMIN_BOOTSTRAP_PASS || "ADMIN_PASS";
      if (data.newPassword === defaultPass) {
        fail(400, "Choose a new personal password different from the default.");
      }
      await run(
        "UPDATE admins SET password_hash=?, must_change_password=0 WHERE id=?",
        hashPassword(data.newPassword),
        activeAdmin.id,
      );
      await audit(actor, "admin_password_change", "admin", activeAdmin.id, "Updated initial password");
      const updated = await one("SELECT * FROM admins WHERE id=?", activeAdmin.id);
      send(200, { admin: sanitizeAdmin(updated) });
      return true;
    }

    // Lock dashboard mutations until bootstrap admin creates a real admin account
    if (activeAdmin.must_create_admin) {
      fail(403, "Create your personal admin account first before managing data.");
    }
    if (activeAdmin.must_change_password) {
      fail(403, "Set your new personal password before accessing the dashboard.");
    }

    // Admin email OTP verification
    if (path === "/api/admin/me/verify/send" && req.method === "POST") {
      const channel = "email";
      const destination = activeAdmin.email;
      if (!destination) {
        fail(400, "Add an email address to this admin account first.");
      }
      const code = String(randomInt(100000, 1000000));
      const now = clock();
      await run(
        "UPDATE admin_otps SET consumed=1 WHERE admin_id=? AND channel=? AND consumed=0",
        activeAdmin.id,
        channel,
      );
      await run(
        "INSERT INTO admin_otps(id,admin_id,channel,destination,code_hash,expires_at,attempts,consumed,created) VALUES(?,?,?,?,?,?,0,0,?)",
        randomUUID(),
        activeAdmin.id,
        channel,
        destination,
        sha256(`${activeAdmin.id}:${channel}:${code}`),
        now + OTP_TTL_MS,
        now,
      );
      const msg = `Your Moxie Admin verification code is ${code}. Expires in 15 minutes.`;
      const delivery = await sendEmail({
        to: destination,
        subject: "Verify Moxie Admin Email",
        text: msg,
      });
      const devExpose = !delivery.delivered && process.env.NODE_ENV !== "production";
      send(200, {
        sent: true,
        delivered: delivery.delivered,
        reason: delivery.reason || null,
        channel,
        ...(devExpose ? { devCode: code } : {}),
      });
      return true;
    }

    if (path === "/api/admin/me/verify/confirm" && req.method === "POST") {
      const data = await readJson(req);
      const channel = "email";
      const code = String(data.code || "").trim();
      const otpRow = await one(
        "SELECT * FROM admin_otps WHERE admin_id=? AND channel=? AND consumed=0 AND expires_at>? ORDER BY created DESC LIMIT 1",
        activeAdmin.id,
        channel,
        clock(),
      );
      if (!otpRow || otpRow.attempts >= 5) fail(400, "Invalid or expired code.");
      if (otpRow.code_hash !== sha256(`${activeAdmin.id}:${channel}:${code}`)) {
        await run("UPDATE admin_otps SET attempts=attempts+1 WHERE id=?", otpRow.id);
        fail(400, "Incorrect verification code.");
      }
      await run("UPDATE admin_otps SET consumed=1 WHERE id=?", otpRow.id);
      await run("UPDATE admins SET email_verified=1 WHERE id=?", activeAdmin.id);
      await audit(actor, "admin_verify_email", "admin", activeAdmin.id, "Verified email");
      const updated = await one("SELECT * FROM admins WHERE id=?", activeAdmin.id);
      send(200, { admin: sanitizeAdmin(updated) });
      return true;
    }

    // Multi-Admin Management
    if (path === "/api/admin/admins" && req.method === "GET") {
      const rows = await all("SELECT * FROM admins ORDER BY created ASC");
      send(200, { admins: rows.map(sanitizeAdmin), canAddAdmins: isOwnerAdmin(activeAdmin) });
      return true;
    }

    if (path === "/api/admin/admins" && req.method === "POST") {
      if (!isOwnerAdmin(activeAdmin)) {
        fail(403, "Forbidden.");
      }
      const data = await readJson(req);
      requireHeavyConfirm(activeAdmin, data);
      const username = normalizeAdminUsername(data.username);
      if (!username || username.toUpperCase() === "ADMIN_USER") {
        fail(400, "Choose a valid username (3–32 chars, not ADMIN_USER).");
      }
      const email =
        typeof data.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())
          ? data.email.trim().toLowerCase()
          : null;
      if (!email) fail(400, "Enter a valid email address.");
      if (await one("SELECT id FROM admins WHERE lower(username)=?", username.toLowerCase())) {
        fail(409, "That admin username already exists.");
      }
      if (await one("SELECT id FROM admins WHERE lower(email)=?", email)) {
        fail(409, "That admin email already exists.");
      }
      const defaultPass = process.env.ADMIN_BOOTSTRAP_PASS || "ADMIN_PASS";
      const id = randomUUID();
      await run(
        "INSERT INTO admins(id,username,password_hash,email,phone,email_verified,phone_verified,is_bootstrap,must_create_admin,must_change_password,created) VALUES(?,?,?,?,NULL,0,0,0,0,1,?)",
        id,
        username,
        hashPassword(defaultPass),
        email,
        clock(),
      );
      await sendEmail({
        to: email,
        subject: "Your Moxie Admin account is ready",
        text: `Hi ${username}, your Moxie Admin account has been created. Sign in using your username and the default admin password, then set your new personal password and verify your email.`,
      }).catch(() => {});
      await audit(actor, "admin_create", "admin", id, `Created admin ${username}`);
      send(201, { admin: sanitizeAdmin(await one("SELECT * FROM admins WHERE id=?", id)) });
      return true;
    }

    const adminDelMatch = path.match(/^\/api\/admin\/admins\/([a-f0-9-]{36})$/);
    if (adminDelMatch && req.method === "DELETE") {
      const data = await readJson(req);
      requireHeavyConfirm(activeAdmin, data);
      const total = (await one("SELECT COUNT(*) AS c FROM admins")).c;
      if (total <= 1) fail(400, "Cannot delete the last remaining admin account.");
      const target = await one("SELECT username FROM admins WHERE id=?", adminDelMatch[1]);
      if (!target) fail(404, "Admin not found.");
      await run("DELETE FROM admins WHERE id=?", adminDelMatch[1]);
      await run("DELETE FROM admin_sessions WHERE lower(admin_email)=?", target.username.toLowerCase());
      await audit(actor, "admin_delete", "admin", adminDelMatch[1], `Removed ${target.username}`);
      send(200, { deleted: true });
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
        unreadNotifications,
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
        one("SELECT COUNT(*) AS c FROM admin_notifications WHERE is_read=0"),
      ]);
      const logs = await all(
        "SELECT * FROM admin_audit_logs ORDER BY created DESC LIMIT 20",
      );
      send(200, {
        storage: db.kind,
        admin: sanitizeAdmin(activeAdmin, computeAgeFromDob),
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
          unreadNotifications: unreadNotifications.c,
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
      requireHeavyConfirm(activeAdmin, data);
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
            : note || "Your application needs updates before approval. Tap to reply or upload additional documents.",
        refType: "guide_chat",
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

    // Direct Email to Guide Applicant (logged into Guide Verification Chat + user inbox notification)
    const guideEmailMatch = path.match(/^\/api\/admin\/guides\/([a-f0-9-]{36})\/email$/);
    if (guideEmailMatch && req.method === "POST") {
      const userId = guideEmailMatch[1];
      const data = await readJson(req);
      const appRow = await one(
        `SELECT ga.*, u.email FROM guide_applications ga JOIN users u ON u.id=ga.user_id WHERE ga.user_id=?`,
        userId,
      );
      if (!appRow) fail(404, "Guide application not found.");
      const targetEmail = !isSyntheticEmail(appRow.email) ? appRow.email : null;
      if (!targetEmail) fail(400, "This applicant has no email address on file.");
      const subject =
        typeof data.subject === "string" && data.subject.trim()
          ? data.subject.trim().slice(0, 140)
          : `Moxie Guide Verification — ${appRow.full_name}`;
      const message =
        typeof data.body === "string" ? data.body.trim().slice(0, 3000) : "";
      if (!message) fail(400, "Enter an email message.");
      const delivery = sendEmail
        ? await sendEmail({
            to: targetEmail,
            subject,
            text: `${message}\n\nYou can also reply directly with images or PDF documents inside the Moxie app under Account → Guide Verification Chat.\n\n— Moxie Review Team`,
          })
        : { delivered: false, reason: "not_configured" };
      const now = clock();
      await run(
        `INSERT INTO guide_messages(
           id,application_id,user_id,sender_role,sender_name,body,attachment_name,attachment_mime,attachment_data,created
         ) VALUES(?,?,?,'admin',?,?,NULL,NULL,NULL,?)`,
        randomUUID(),
        appRow.id,
        userId,
        actor,
        `[Email: ${subject}]\n${message}`,
        now,
      );
      await notifyUser(userId, {
        kind: "guide_email",
        title: `Email from Moxie Review: ${subject}`,
        body: message.slice(0, 180),
        refType: "guide_chat",
        refId: userId,
      });
      await audit(
        actor,
        "guide_email_sent",
        "user",
        userId,
        `delivered=${Boolean(delivery?.delivered)} subject=${subject}`,
      );
      send(200, {
        ok: true,
        delivered: Boolean(delivery?.delivered),
        reason: delivery?.reason || null,
      });
      return true;
    }

    // Admin ↔ User Guide Verification Chat (with image & doc attachments)
    const guideMsgsMatch = path.match(/^\/api\/admin\/guides\/([a-f0-9-]{36})\/messages$/);
    if (guideMsgsMatch && req.method === "GET") {
      const userId = guideMsgsMatch[1];
      const appRow = await one(
        `SELECT ga.id, ga.user_id, ga.full_name, ga.specialty, ga.license_number, ga.status, ga.doc_name, ga.doc_mime, u.email
         FROM guide_applications ga JOIN users u ON u.id=ga.user_id WHERE ga.user_id=?`,
        userId,
      );
      if (!appRow) fail(404, "Guide application not found.");
      const rows = await all(
        `SELECT id, sender_role, sender_name, body, attachment_name, attachment_mime, created,
                CASE WHEN attachment_data IS NOT NULL AND attachment_data != '' THEN 1 ELSE 0 END AS has_attachment
         FROM guide_messages WHERE user_id=? ORDER BY created ASC LIMIT 200`,
        userId,
      );
      send(200, {
        application: {
          id: appRow.id,
          userId: appRow.user_id,
          fullName: appRow.full_name,
          email: isSyntheticEmail(appRow.email) ? null : appRow.email,
          specialty: appRow.specialty,
          licenseNumber: appRow.license_number,
          status: appRow.status,
          docName: appRow.doc_name,
          docMime: appRow.doc_mime,
        },
        messages: rows.map((m) => ({
          id: m.id,
          senderRole: m.sender_role,
          senderName: m.sender_name,
          body: m.body,
          hasAttachment: Boolean(m.has_attachment),
          attachmentName: m.attachment_name || null,
          attachmentMime: m.attachment_mime || null,
          created: m.created,
        })),
      });
      return true;
    }

    if (guideMsgsMatch && req.method === "POST") {
      const userId = guideMsgsMatch[1];
      const appRow = await one(
        `SELECT ga.*, u.email FROM guide_applications ga JOIN users u ON u.id=ga.user_id WHERE ga.user_id=?`,
        userId,
      );
      if (!appRow) fail(404, "Guide application not found.");
      const data = await readJson(req, 6_000_000);
      const att = data.attachmentData
        ? validateAttachmentUpload(
            data.attachmentData,
            data.attachmentMime,
            data.attachmentName,
          )
        : null;
      const msgText =
        typeof data.body === "string" ? data.body.trim().slice(0, 2000) : "";
      if (!msgText && !att)
        fail(400, "Enter a message or attach an image/document.");
      const id = randomUUID();
      const now = clock();
      const storedBody = msgText || (att ? `Attached ${att.attachmentName}` : "");
      await run(
        `INSERT INTO guide_messages(
           id,application_id,user_id,sender_role,sender_name,body,attachment_name,attachment_mime,attachment_data,created
         ) VALUES(?,?,?,'admin',?,?,?,?,?,?)`,
        id,
        appRow.id,
        userId,
        actor,
        storedBody,
        att?.attachmentName || null,
        att?.attachmentMime || null,
        att?.attachmentData || null,
        now,
      );
      await notifyUser(userId, {
        kind: "guide_message",
        title: "Message from Moxie Review Team",
        body: storedBody.slice(0, 180),
        refType: "guide_chat",
        refId: userId,
      });
      if (data.alsoEmail !== false && sendEmail && !isSyntheticEmail(appRow.email)) {
        void sendEmail({
          to: appRow.email,
          subject: "Update on your Moxie Guide verification",
          text: `${storedBody}\n\nOpen the Moxie app (Account → Guide Verification Chat) to reply or upload requested documents.\n\n— Moxie Review Team`,
        }).catch(() => {});
      }
      await audit(
        actor,
        "guide_chat_message",
        "user",
        userId,
        att ? `attachment=${att.attachmentName}` : "text_message",
      );
      send(201, {
        message: {
          id,
          senderRole: "admin",
          senderName: actor,
          body: storedBody,
          hasAttachment: Boolean(att),
          attachmentName: att?.attachmentName || null,
          attachmentMime: att?.attachmentMime || null,
          created: now,
        },
      });
      return true;
    }

    const guideAttMatch = path.match(
      /^\/api\/admin\/guides\/([a-f0-9-]{36})\/messages\/([a-f0-9-]{36})\/attachment$/,
    );
    if (guideAttMatch && req.method === "GET") {
      const msg = await one(
        "SELECT attachment_name, attachment_mime, attachment_data FROM guide_messages WHERE id=? AND user_id=?",
        guideAttMatch[2],
        guideAttMatch[1],
      );
      if (!msg || !msg.attachment_data) fail(404, "Attachment not found.");
      const raw = String(msg.attachment_data);
      const comma = raw.indexOf(",");
      const buf = Buffer.from(comma >= 0 ? raw.slice(comma + 1) : raw, "base64");
      const mime = msg.attachment_mime || "application/octet-stream";
      const disp =
        mime.startsWith("image/") || mime === "application/pdf"
          ? "inline"
          : "attachment";
      const safeName = String(msg.attachment_name || "attachment").replace(
        /[^a-zA-Z0-9._-]/g,
        "_",
      );
      res.setHeader("Content-Type", mime);
      res.setHeader("Content-Disposition", `${disp}; filename="${safeName}"`);
      res.writeHead(200);
      res.end(buf);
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

    if (path === "/api/admin/users/clear-all" && req.method === "POST") {
      const data = await readJson(req);
      requireHeavyConfirm(activeAdmin, data);
      const countRow = await one("SELECT COUNT(*) AS c FROM users");
      const deletedCount = countRow ? countRow.c : 0;
      await run("DELETE FROM users");
      await run(
        "DELETE FROM rooms WHERE NOT EXISTS(SELECT 1 FROM room_members rm WHERE rm.room_id=rooms.id)",
      );
      await audit(
        actor,
        "users_clear_all",
        "users",
        "all",
        `Deleted all ${deletedCount} user account(s)`,
      );
      send(200, { ok: true, deleted: deletedCount });
      return true;
    }

    const userModMatch = path.match(/^\/api\/admin\/users\/([a-f0-9-]{36})$/);
    if (userModMatch && req.method === "PATCH") {
      const data = await readJson(req);
      requireHeavyConfirm(activeAdmin, data);
      const userId = userModMatch[1];
      const existing = await one("SELECT * FROM users WHERE id=?", userId);
      if (!existing) fail(404, "User not found.");
      const nextName =
        typeof data.name === "string" && data.name.trim()
          ? data.name.trim().slice(0, 40)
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
      requireHeavyConfirm(activeAdmin, data);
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
      requireHeavyConfirm(activeAdmin, data);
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
