import { createServer } from "node:http";
import { openDatabase } from "./db.mjs";
import {
  randomBytes,
  randomInt,
  randomUUID,
  createHash,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { musicByMood } from "../shared/music.mjs";
import { roleIds, roomTags } from "../shared/community.mjs";
import {
  computeAgeFromDob,
  genderOptions,
  isSyntheticEmail,
  normalizePhoneE164,
  passwordValidationError,
  SYNTHETIC_EMAIL_DOMAIN,
} from "../shared/validation.mjs";
import { spotifyCatalog } from "./spotify.mjs";
import { extractKeywords, inferCategory, scoreFaqMatch } from "./faq.mjs";
import { sendEmail, sendExpoPush, sendSms } from "./mailer.mjs";
import { createAdminHandler } from "./adminRoutes.mjs";
import { generateCompanionReply } from "./chatbot.mjs";

const validateAvatarUrl = (raw) => {
  if (raw === undefined) return undefined;
  if (raw === null || raw === "") return null;
  if (typeof raw !== "string") fail(400, "Invalid profile picture.");
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^preset:(sage|sun|moon|clay|wave|plum)$/.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed)) {
    if (trimmed.length > 900_000) fail(413, "Profile picture is too large (max ~650 KB).");
    return trimmed;
  }
  fail(400, "Choose a preset avatar or upload a cropped JPG/PNG/WebP image.");
};

const SESSION_TTL_MS = 90 * 86400000;
const DAY_MS = 86400000;
const OTP_TTL_MS = 15 * 60000;
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_MEDIA_DATA_BYTES = 5_000_000; // ~3.7MB raw binary as base64 data URI
const ALLOWED_GUIDE_KINDS = ["guidance", "video", "image", "faq"];
const ALLOWED_TICKET_CATEGORIES = ["account", "guide", "bug", "safety", "feedback", "other"];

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

const generateOtp = () => String(randomInt(100000, 1000000));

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
    isSyntheticEmail(email) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    fail(400, "Enter a valid email address.");
  return email;
};

const requireStrongPassword = (password) => {
  const msg = passwordValidationError(password);
  if (msg) fail(400, msg);
  return password;
};

const validateMediaUrl = (raw, kind) => {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    if (trimmed.length > 1000) fail(400, "Media URL is too long.");
    return trimmed;
  }
  const allowedPrefix =
    kind === "image"
      ? /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i
      : /^data:video\/(mp4|webm|quicktime);base64,/i;
  if (kind === "image" || kind === "video") {
    if (!allowedPrefix.test(trimmed)) {
      fail(400, `Upload a valid ${kind} file or paste an https:// link.`);
    }
    if (trimmed.length > MAX_MEDIA_DATA_BYTES) {
      fail(413, `Uploaded ${kind} is too large (max ~3.5 MB).`);
    }
    return trimmed;
  }
  fail(400, "Invalid media link.");
};

const validateDocUpload = (docData, docMime, docName) => {
  if (typeof docData !== "string" || !docData.trim())
    fail(400, "Upload a PDF or photo of your certification or degree.");
  const trimmed = docData.trim();
  if (!/^data:(application\/pdf|image\/(png|jpeg|jpg|webp));base64,/i.test(trimmed)) {
    fail(400, "Certification document must be a PDF, JPG, PNG, or WebP file.");
  }
  if (trimmed.length > MAX_MEDIA_DATA_BYTES) {
    fail(413, "Certification document is too large (max ~3.5 MB).");
  }
  const cleanMime =
    typeof docMime === "string" && docMime.trim()
      ? docMime.trim().slice(0, 80)
      : trimmed.slice(5, trimmed.indexOf(";"));
  const cleanName =
    typeof docName === "string" && docName.trim()
      ? docName.trim().slice(0, 120)
      : cleanMime === "application/pdf"
        ? "credential.pdf"
        : "credential.jpg";
  return { docData: trimmed, docMime: cleanMime, docName: cleanName };
};

const ALLOWED_ATTACHMENT_DATA_RE =
  /^data:(application\/pdf|text\/plain|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|image\/(png|jpeg|jpg|webp|gif));base64,/i;

const validateAttachmentUpload = (dataUrl, mime, name) => {
  if (!dataUrl) return null;
  if (typeof dataUrl !== "string") fail(400, "Invalid attachment.");
  const trimmed = dataUrl.trim();
  if (!ALLOWED_ATTACHMENT_DATA_RE.test(trimmed)) {
    fail(
      400,
      "Attachment must be an image (JPG/PNG/WebP/GIF), PDF, TXT, or Word document.",
    );
  }
  if (trimmed.length > MAX_MEDIA_DATA_BYTES) {
    fail(413, "Attachment is too large (max ~3.5 MB).");
  }
  const cleanMime =
    typeof mime === "string" && mime.trim()
      ? mime.trim().slice(0, 100)
      : trimmed.slice(5, trimmed.indexOf(";"));
  const cleanName =
    typeof name === "string" && name.trim()
      ? name.trim().replace(/[^a-zA-Z0-9._ -]/g, "_").slice(0, 120)
      : cleanMime.includes("pdf")
        ? "document.pdf"
        : cleanMime.startsWith("image/")
          ? "image.jpg"
          : "attachment.bin";
  return { attachmentData: trimmed, attachmentMime: cleanMime, attachmentName: cleanName };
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
  adminEmail = process.env.ADMIN_EMAIL,
  adminPassword = process.env.ADMIN_PASSWORD,
} = {}) {
  const db = openDatabase({ database, tursoUrl, tursoToken });

  async function ensureColumn(table, column, definition) {
    const cols = await db.all(`PRAGMA table_info(${table})`);
    if (cols.some((c) => c.name === column)) return;
    try {
      await db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    } catch (err) {
      if (!/duplicate column/i.test(String(err?.message || ""))) throw err;
    }
  }

  const initSchema = async () => {
    await db.init(`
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
      CREATE TABLE IF NOT EXISTS guide_applications(
        id TEXT PRIMARY KEY,
        user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        full_name TEXT NOT NULL,
        specialty TEXT NOT NULL,
        license_number TEXT NOT NULL,
        bio TEXT,
        doc_name TEXT NOT NULL,
        doc_mime TEXT NOT NULL,
        doc_data TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        admin_note TEXT,
        submitted_at INTEGER NOT NULL,
        reviewed_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS verification_codes(
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        channel TEXT NOT NULL,
        destination TEXT NOT NULL,
        purpose TEXT NOT NULL,
        code_hash TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        consumed INTEGER NOT NULL DEFAULT 0,
        created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS notifications(
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        ref_type TEXT,
        ref_id TEXT,
        is_read INTEGER NOT NULL DEFAULT 0,
        created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS push_tokens(
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        platform TEXT,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS support_tickets(
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category TEXT NOT NULL,
        subject TEXT NOT NULL,
        body TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        admin_reply TEXT,
        created INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS admin_sessions(
        token_hash TEXT PRIMARY KEY,
        admin_email TEXT NOT NULL,
        session_until INTEGER NOT NULL,
        created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS admin_audit_logs(
        id TEXT PRIMARY KEY,
        admin_email TEXT NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        detail TEXT,
        created INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS message_connection ON messages(connection_id,id);
      CREATE INDEX IF NOT EXISTS circle_message_idx ON circle_messages(circle_id,id);
      CREATE INDEX IF NOT EXISTS room_message_idx ON room_messages(room_id,id);
      CREATE INDEX IF NOT EXISTS notif_user_idx ON notifications(user_id,created);
    `);

    // Idempotent column migrations for existing SQLite / Turso databases.
    await ensureColumn("users", "phone", "TEXT");
    await ensureColumn("users", "email_verified", "INTEGER NOT NULL DEFAULT 0");
    await ensureColumn("users", "phone_verified", "INTEGER NOT NULL DEFAULT 0");
    await ensureColumn("users", "dob", "TEXT");
    await ensureColumn("users", "gender", "TEXT");
    await ensureColumn("users", "notifications_silent", "INTEGER NOT NULL DEFAULT 0");
    await ensureColumn("users", "public_key", "TEXT");
    await ensureColumn("users", "verification_status", "TEXT NOT NULL DEFAULT 'none'");
    await ensureColumn("users", "license_number", "TEXT");
    await ensureColumn("users", "verification_note", "TEXT");
    await ensureColumn("users", "verified_at", "INTEGER");
    await ensureColumn("users", "avatar_url", "TEXT");

    await db.init(`
      CREATE TABLE IF NOT EXISTS admins(
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        email TEXT,
        phone TEXT,
        email_verified INTEGER NOT NULL DEFAULT 0,
        phone_verified INTEGER NOT NULL DEFAULT 0,
        is_bootstrap INTEGER NOT NULL DEFAULT 0,
        must_create_admin INTEGER NOT NULL DEFAULT 0,
        created INTEGER NOT NULL,
        last_login_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS admin_otps(
        id TEXT PRIMARY KEY,
        admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
        channel TEXT NOT NULL,
        destination TEXT NOT NULL,
        code_hash TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        consumed INTEGER NOT NULL DEFAULT 0,
        created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS admin_notifications(
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        link_tab TEXT,
        ref_id TEXT,
        is_read INTEGER NOT NULL DEFAULT 0,
        created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS guide_messages(
        id TEXT PRIMARY KEY,
        application_id TEXT NOT NULL REFERENCES guide_applications(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        sender_role TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        body TEXT NOT NULL,
        attachment_name TEXT,
        attachment_mime TEXT,
        attachment_data TEXT,
        created INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS guide_messages_user_idx ON guide_messages(user_id,created);
      CREATE INDEX IF NOT EXISTS admin_notif_idx ON admin_notifications(created);
    `);

    const existingAdmins = await db.one("SELECT COUNT(*) AS c FROM admins");
    if (!existingAdmins || existingAdmins.c === 0) {
      const bootUser = process.env.ADMIN_BOOTSTRAP_USER || "ADMIN_USER";
      const bootPass = process.env.ADMIN_BOOTSTRAP_PASS || "ADMIN_PASS";
      await db.run(
        "INSERT OR IGNORE INTO admins(id,username,password_hash,email,phone,email_verified,phone_verified,is_bootstrap,must_create_admin,created) VALUES(?,?,?,NULL,NULL,0,0,1,1,?)",
        randomUUID(),
        bootUser,
        hashPassword(bootPass),
        clock(),
      );
    }

    await ensureColumn("circle_guides", "kind", "TEXT NOT NULL DEFAULT 'guidance'");
    await ensureColumn("admins", "must_change_password", "INTEGER NOT NULL DEFAULT 0");
    await ensureColumn("admins", "dob", "TEXT");
    await ensureColumn("admins", "gender", "TEXT");
    await ensureColumn("admins", "avatar_url", "TEXT");
    await ensureColumn("admins", "notifications_silent", "INTEGER NOT NULL DEFAULT 0");
    await ensureColumn("circle_guides", "media_url", "TEXT");
    await ensureColumn("circle_guides", "media_mime", "TEXT");
    await ensureColumn("circle_guides", "keywords", "TEXT");
    await ensureColumn("messages", "encrypted", "INTEGER NOT NULL DEFAULT 0");

    await db.run(
      "CREATE UNIQUE INDEX IF NOT EXISTS users_phone_unique ON users(phone) WHERE phone IS NOT NULL",
    );
    // Preserve already-verified prototype guides when migrating older databases.
    await db.run(
      "UPDATE users SET verification_status='verified' WHERE is_verified_guide=1 AND (verification_status IS NULL OR verification_status='none')",
    );
  };

  const ready = initSchema();

  const one = (sql, ...args) => db.one(sql, ...args);
  const all = (sql, ...args) => db.all(sql, ...args);
  const run = (sql, ...args) => db.run(sql, ...args);

  const notifyUser = async (
    userId,
    { kind, title, body: msgBody, refType = null, refId = null },
  ) => {
    try {
      const target = await one(
        "SELECT id, notifications_silent FROM users WHERE id=?",
        userId,
      );
      if (!target) return;
      const now = clock();
      await run(
        "INSERT INTO notifications(id,user_id,kind,title,body,ref_type,ref_id,is_read,created) VALUES(?,?,?,?,?,?,?,0,?)",
        randomUUID(),
        userId,
        kind,
        String(title).slice(0, 120),
        String(msgBody).slice(0, 400),
        refType,
        refId ? String(refId) : null,
        now,
      );
      if (!target.notifications_silent) {
        const tokens = await all(
          "SELECT token FROM push_tokens WHERE user_id=?",
          userId,
        );
        if (tokens.length > 0) {
          void sendExpoPush(
            tokens.map((t) => ({
              to: t.token,
              sound: "default",
              title: String(title).slice(0, 80),
              body: String(msgBody).slice(0, 180),
              data: { kind, refType, refId },
            })),
          );
        }
      }
    } catch {
      // Notifications must never break primary user actions.
    }
  };

  const notifyAdmins = async ({
    kind,
    title,
    body: msgBody,
    linkTab = "overview",
    refId = null,
  }) => {
    try {
      await run(
        "INSERT INTO admin_notifications(id,kind,title,body,link_tab,ref_id,is_read,created) VALUES(?,?,?,?,?,?,0,?)",
        randomUUID(),
        String(kind || "info").slice(0, 40),
        String(title || "Moxie Alert").slice(0, 140),
        String(msgBody || "").slice(0, 400),
        linkTab ? String(linkTab).slice(0, 40) : null,
        refId ? String(refId).slice(0, 80) : null,
        clock(),
      );
    } catch {
      // Non-fatal
    }
  };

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
    verificationStatus: user.verification_status || "none",
    publicKey: user.public_key || null,
    avatarUrl: user.avatar_url || null,
  });

  const meUser = (user) => ({
    ...publicUser(user),
    email: isSyntheticEmail(user.email) ? null : user.email,
    phone: user.phone || null,
    emailVerified: Boolean(user.email_verified),
    phoneVerified: Boolean(user.phone_verified),
    dob: user.dob || null,
    age: user.dob ? computeAgeFromDob(user.dob) : null,
    gender: user.gender || null,
    notificationsSilent: Boolean(user.notifications_silent),
    licenseNumber: user.license_number || null,
    verificationNote: user.verification_note || null,
    mood: user.discover_until > clock() ? user.mood : null,
    discoverable: user.discover_until > clock(),
  });

  const isApprovedGuide = (user) =>
    user.role === "specialist" &&
    Boolean(user.is_verified_guide) &&
    user.verification_status === "verified";

  const issueSession = async (userId) => {
    const token = randomBytes(32).toString("hex");
    const now = clock();
    await run("DELETE FROM sessions WHERE session_until<=?", now);
    await run(
      "INSERT INTO sessions(token_hash,user_id,session_until,created) VALUES(?,?,?,?)",
      hash(token),
      userId,
      now + SESSION_TTL_MS,
      now,
    );
    return token;
  };

  const findUserByIdentifier = async (raw) => {
    if (typeof raw !== "string" || !raw.trim()) return null;
    const trimmed = raw.trim();
    if (trimmed.includes("@")) {
      return await one("SELECT * FROM users WHERE email=?", trimmed.toLowerCase());
    }
    const phone = normalizePhoneE164(trimmed);
    if (!phone) return null;
    return await one("SELECT * FROM users WHERE phone=?", phone);
  };

  const createAndDeliverOtp = async ({ user, channel, destination, purpose }) => {
    const generated = generateOtp();
    const now = clock();

    const subject =
      purpose === "reset"
        ? "Reset your Moxie password"
        : "Verify your Moxie email";
    const msg =
      purpose === "reset"
        ? `Your Moxie password reset code is ${generated}. It expires in 15 minutes.`
        : `Your Moxie verification code is ${generated}. It expires in 15 minutes.`;

    const delivery =
      channel === "email"
        ? await sendEmail({ to: destination, subject, text: msg })
        : await sendSms({ to: destination, body: msg });

    // Optional private server-only env fallback when live provider isn't configured yet.
    const envFallback =
      !delivery.delivered
        ? channel === "email"
          ? process.env.FALLBACK_EMAIL_OTP
          : process.env.FALLBACK_SMS_OTP
        : null;
    const activeCode =
      typeof envFallback === "string" && /^\d{6}$/.test(envFallback.trim())
        ? envFallback.trim()
        : generated;

    await run(
      "UPDATE verification_codes SET consumed=1 WHERE user_id=? AND channel=? AND purpose=? AND consumed=0",
      user.id,
      channel,
      purpose,
    );
    await run(
      "INSERT INTO verification_codes(id,user_id,channel,destination,purpose,code_hash,expires_at,attempts,consumed,created) VALUES(?,?,?,?,?,?,?,0,0,?)",
      randomUUID(),
      user.id,
      channel,
      destination,
      purpose,
      hash(`${user.id}:${purpose}:${activeCode}`),
      now + OTP_TTL_MS,
      now,
    );

    const devExpose =
      !delivery.delivered &&
      !envFallback &&
      process.env.NODE_ENV !== "production";
    return {
      sent: true,
      delivered: delivery.delivered,
      reason: delivery.reason || null,
      channel,
      ...(devExpose ? { devCode: activeCode } : {}),
    };
  };

  const pruneExpiredRooms = async () => {
    await run("DELETE FROM rooms WHERE expires_at<=?", clock());
  };

  const formatRoom = async (row, userId) => {
    const memberCount = (
      await one(
        "SELECT COUNT(*) AS count FROM room_members WHERE room_id=?",
        row.id,
      )
    ).count;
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

  const formatGuideRow = (g) => ({
    id: g.id,
    kind: g.kind || "guidance",
    title: g.title,
    body: g.body,
    mediaUrl: g.media_url || null,
    mediaMime: g.media_mime || null,
    pinned: Boolean(g.pinned),
    created: g.created,
    author: {
      id: g.author_id,
      name: g.author_name,
      specialty: g.author_specialty,
      isVerifiedGuide: Boolean(g.author_verified),
    },
  });

  const createUniqueRoom = async ({
    name,
    mood,
    tags,
    isPrivate,
    creatorId,
    maxMembers = 8,
  }) => {
    let code = generateRoomCode();
    for (let i = 0; i < 10; i++) {
      if (!(await one("SELECT 1 FROM rooms WHERE code=?", code))) break;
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
      "SELECT id,name,role,specialty,bio,is_verified_guide,verification_status,public_key,avatar_url FROM users WHERE id=?",
      row.creator_id,
    );
    const memberCount = (
      await one(
        "SELECT COUNT(*) AS count FROM circle_members WHERE circle_id=?",
        row.id,
      )
    ).count;
    const guideCount = (
      await one(
        "SELECT COUNT(*) AS count FROM circle_guides WHERE circle_id=?",
        row.id,
      )
    ).count;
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
  const typingState = new Map(); // ephemeral key -> Map<userId, { name, until }>
  const pruneTyping = (key) => {
    const now = clock();
    const bucket = typingState.get(key);
    if (!bucket) return [];
    const active = [];
    for (const [uid, info] of bucket) {
      if (info.until <= now) bucket.delete(uid);
      else active.push({ id: uid, name: info.name });
    }
    if (bucket.size === 0) typingState.delete(key);
    return active;
  };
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

  async function body(req, maxBytes = 65536) {
    let input = "";
    for await (const chunk of req) {
      input += chunk;
      if (Buffer.byteLength(input) > maxBytes)
        fail(413, "Request is too large.");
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

  async function connect(sender, recipient, actorName) {
    if (
      sender === recipient ||
      !(await one("SELECT id FROM users WHERE id=?", recipient)) ||
      (await blocked(sender, recipient))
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
    await notifyUser(recipient, {
      kind: "peer_invite",
      title: "New peer invite",
      body: `${actorName} sent you a 1-on-1 connection request.`,
      refType: "connection",
      refId: id,
    });
    return { id, status: "pending" };
  }

  async function connection(user, id, accepted = false) {
    const row = await one(
      "SELECT * FROM connections WHERE id=? AND (sender=? OR recipient=?)",
      id,
      user.id,
      user.id,
    );
    if (!row || (await blocked(row.sender, row.recipient)))
      fail(404, "Connection unavailable.");
    if (accepted && row.status !== "accepted")
      fail(403, "Both people must accept before chatting.");
    return row;
  }

  const handleAdmin = createAdminHandler({
    db,
    clock,
    fail,
    limit,
    readJson: (req, max = 65536) => body(req, max),
    notifyUser,
    notifyAdmins,
    validateAvatarUrl,
    validateAttachmentUpload,
    computeAgeFromDob,
    hashPassword,
    verifyPassword,
    sendEmail,
    sendSms,
    adminEmail,
    adminPassword,
  });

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
      const reqHost = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
      let isSameOrigin = false;
      if (origin && reqHost) {
        try {
          isSameOrigin = new URL(origin).host.toLowerCase() === reqHost;
        } catch {
          isSameOrigin = false;
        }
      }
      if (
        origin &&
        !isSameOrigin &&
        !allowedOrigins.includes(origin) &&
        !allowedOrigins.includes("*")
      )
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

      const ip = req.headers["x-moxie-client-ip"] || req.socket.remoteAddress;
      limit(`ip:${ip}`, 400, 60000);
      const url = new URL(req.url, "http://localhost");
      const path = url.pathname;

      if (path === "/api/health" && req.method === "GET")
        return send(200, { ok: true, app: "moxie", version: "1.6.2", storage: db.kind });

      await ready;

      // Admin Dashboard & API
      if (await handleAdmin(req, res, url, send, ip)) return;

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

      // --- Registration (Email and/or Phone + Strong Password + Guide Application) ---
      if (path === "/api/auth/register" && req.method === "POST") {
        limit(`signup:${ip}`, 15, 3600000);
        const data = await body(req, 6_000_000);
        if (data.consent !== true)
          fail(400, "Please agree to create your Moxie account.");

        const hasEmail = typeof data.email === "string" && data.email.trim().length > 0;
        const hasPhone = typeof data.phone === "string" && data.phone.trim().length > 0;
        if (!hasEmail && !hasPhone)
          fail(400, "Enter an email address or mobile number.");

        const email = hasEmail ? normalizeEmail(data.email) : null;
        const phone = hasPhone ? normalizePhoneE164(data.phone) : null;
        if (hasPhone && !phone)
          fail(400, "Enter a valid mobile number with country code.");

        requireStrongPassword(data.password);
        const name = text(data.name, 40, "Display name");
        const role = data.role;
        if (!roleIds.includes(role)) fail(400, "Choose a valid role.");

        let dob = null;
        if (data.dob !== undefined && data.dob !== null && data.dob !== "") {
          if (computeAgeFromDob(data.dob) === null)
            fail(400, "Enter a valid date of birth (age 13–120).");
          dob = data.dob;
        }
        let gender = null;
        if (data.gender !== undefined && data.gender !== null && data.gender !== "") {
          const validGenders = genderOptions.map((g) => g.id);
          if (!validGenders.includes(data.gender))
            fail(400, "Choose a valid gender option.");
          gender = data.gender;
        }

        const isSpecialist = role === "specialist";
        let specialty = null;
        let bio = null;
        let licenseNumber = null;
        let uploadedDoc = null;

        if (isSpecialist) {
          specialty = text(data.specialty, 60, "Specialty");
          bio = optionalText(data.bio, 300, "Bio");
          licenseNumber = text(
            data.licenseNumber,
            80,
            "Registration / license number",
          );
          uploadedDoc = validateDocUpload(
            data.docData,
            data.docMime,
            data.docName,
          );
        }

        const storedEmail =
          email || `p-${phone.replace(/\D/g, "")}${SYNTHETIC_EMAIL_DOMAIN}`;

        if (email && (await one("SELECT id FROM users WHERE email=?", email)))
          fail(409, "An account with that email already exists.");
        if (phone && (await one("SELECT id FROM users WHERE phone=?", phone)))
          fail(409, "An account with that mobile number already exists.");

        const id = randomUUID();
        const now = clock();
        const publicKey =
          typeof data.publicKey === "string" && data.publicKey.length <= 120
            ? data.publicKey.trim()
            : null;
        try {
          await run(
            `INSERT INTO users(
               id,email,password_hash,name,role,specialty,bio,is_verified_guide,
               phone,dob,gender,verification_status,license_number,public_key,created
             ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            id,
            storedEmail,
            hashPassword(data.password),
            name,
            role,
            specialty,
            bio,
            0, // New Guides always start pending until manual admin review
            phone,
            dob,
            gender,
            isSpecialist ? "pending" : "none",
            licenseNumber,
            publicKey,
            now,
          );
          if (isSpecialist && uploadedDoc) {
            await run(
              `INSERT INTO guide_applications(
                 id,user_id,full_name,specialty,license_number,bio,doc_name,doc_mime,doc_data,status,submitted_at
               ) VALUES(?,?,?,?,?,?,?,?,?,'pending',?)`,
              randomUUID(),
              id,
              text(data.fullName || name, 80, "Full name"),
              specialty,
              licenseNumber,
              bio,
              uploadedDoc.docName,
              uploadedDoc.docMime,
              uploadedDoc.docData,
              now,
            );
          }
        } catch (err) {
          if (/UNIQUE/i.test(String(err?.message ?? ""))) {
            fail(
              409,
              "An account with that email or mobile number already exists.",
            );
          }
          throw err;
        }

        const token = await issueSession(id);
        const user = await one("SELECT * FROM users WHERE id=?", id);
        if (isSpecialist) {
          await notifyUser(id, {
            kind: "guide_review",
            title: "Guide application submitted",
            body: "Your credentials are pending manual review. You can use regular Moxie features while we verify your ID.",
            refType: "guide_chat",
            refId: id,
          });
          await notifyAdmins({
            kind: "guide_application",
            title: "New Guide Application",
            body: `${name} applied as ${specialty || "Specialist"} (${licenseNumber || "pending ID"}).`,
            linkTab: "guides",
            refId: id,
          });
        } else {
          await notifyAdmins({
            kind: "new_user",
            title: "New User Registered",
            body: `${name} joined Moxie (${role}).`,
            linkTab: "users",
            refId: id,
          });
        }
        return send(201, { token, user: meUser(user) });
      }

      // --- Login with Email OR Phone ---
      if (path === "/api/auth/login" && req.method === "POST") {
        limit(`login:${ip}`, 20, 900000);
        const data = await body(req);
        const identifier = data.identifier ?? data.email ?? data.phone;
        if (typeof identifier !== "string" || !identifier.trim())
          fail(400, "Enter your email address or mobile number.");
        if (typeof data.password !== "string" || !data.password)
          fail(400, "Enter your password.");
        const user = await findUserByIdentifier(identifier);
        if (!user || !verifyPassword(data.password, user.password_hash))
          fail(401, "Email/mobile or password did not match.");
        const token = await issueSession(user.id);
        return send(200, { token, user: meUser(user) });
      }

      // --- Forgot Password / Reset Password ---
      if (path === "/api/auth/forgot-password" && req.method === "POST") {
        limit(`forgot:${ip}`, 10, 3600000);
        const data = await body(req);
        const identifier = data.identifier ?? data.email ?? data.phone;
        const user = await findUserByIdentifier(identifier);
        if (!user) {
          return send(200, {
            sent: true,
            delivered: false,
            reason: "generic",
            message:
              "If an account matches that email or mobile number, a reset code is ready.",
          });
        }
        const viaPhone =
          typeof identifier === "string" && !identifier.includes("@");
        const channel = viaPhone && user.phone ? "sms" : "email";
        const destination =
          channel === "sms"
            ? user.phone
            : isSyntheticEmail(user.email)
              ? null
              : user.email;
        if (!destination) {
          return send(200, {
            sent: true,
            delivered: false,
            reason: "no_destination",
          });
        }
        const res = await createAndDeliverOtp({
          user,
          channel,
          destination,
          purpose: "reset",
        });
        return send(200, res);
      }

      if (path === "/api/auth/reset-password" && req.method === "POST") {
        limit(`reset:${ip}`, 15, 3600000);
        const data = await body(req);
        const identifier = data.identifier ?? data.email ?? data.phone;
        const code = text(data.code, 10, "Reset code").replace(/\s/g, "");
        requireStrongPassword(data.newPassword);
        const user = await findUserByIdentifier(identifier);
        if (!user) fail(400, "Invalid or expired reset code.");
        const otpRow = await one(
          `SELECT * FROM verification_codes
           WHERE user_id=? AND purpose='reset' AND consumed=0 AND expires_at>?
           ORDER BY created DESC LIMIT 1`,
          user.id,
          clock(),
        );
        if (!otpRow || otpRow.attempts >= 5)
          fail(400, "Invalid or expired reset code.");
        const expected = hash(`${user.id}:reset:${code}`);
        if (otpRow.code_hash !== expected) {
          await run(
            "UPDATE verification_codes SET attempts=attempts+1 WHERE id=?",
            otpRow.id,
          );
          fail(400, "Incorrect reset code.");
        }
        await run("UPDATE verification_codes SET consumed=1 WHERE id=?", otpRow.id);
        await run(
          "UPDATE users SET password_hash=? WHERE id=?",
          hashPassword(data.newPassword),
          user.id,
        );
        await run("DELETE FROM sessions WHERE user_id=?", user.id);
        await notifyUser(user.id, {
          kind: "security",
          title: "Password updated",
          body: "Your Moxie password was reset. If this wasn't you, contact support immediately.",
          refType: "security",
          refId: user.id,
        });
        return send(200, { reset: true });
      }

      // --- Auth middleware ---
      const auth = req.headers.authorization;
      const tokenStr =
        typeof auth === "string" && /^Bearer [a-f0-9]{64}$/.test(auth)
          ? auth.slice(7)
          : null;
      const session =
        tokenStr &&
        (await one(
          "SELECT user_id FROM sessions WHERE token_hash=? AND session_until>?",
          hash(tokenStr),
          clock(),
        ));
      const user =
        session && (await one("SELECT * FROM users WHERE id=?", session.user_id));
      if (!user)
        fail(
          401,
          "Please sign in to your Moxie account to access Community.",
        );
      limit(`user:${user.id}`, 300, 60000);

      if (path === "/api/auth/logout" && req.method === "POST") {
        await run("DELETE FROM sessions WHERE token_hash=?", hash(tokenStr));
        return send(200, { loggedOut: true });
      }

      if (path === "/api/me" && req.method === "GET")
        return send(200, meUser(user));

      if (path === "/api/me" && req.method === "PATCH") {
        const data = await body(req, 1_200_000);
        const name =
          data.name === undefined
            ? user.name
            : text(data.name, 40, "Display name");
        let nextEmail = user.email;
        let emailVerified = user.email_verified;
        if (data.email !== undefined) {
          if (data.email === "" || data.email === null) {
            if (!user.phone && !data.phone)
              fail(400, "Keep at least an email or mobile number on your account.");
            nextEmail = `p-${(user.phone || data.phone).replace(/\D/g, "")}${SYNTHETIC_EMAIL_DOMAIN}`;
            emailVerified = 0;
          } else {
            const normalized = normalizeEmail(data.email);
            if (normalized !== user.email) {
              if (await one("SELECT id FROM users WHERE email=? AND id<>?", normalized, user.id))
                fail(409, "That email is already linked to another account.");
              nextEmail = normalized;
              emailVerified = 0;
            }
          }
        }
        let nextPhone = user.phone;
        let phoneVerified = user.phone_verified;
        if (data.phone !== undefined) {
          if (data.phone === "" || data.phone === null) {
            if (isSyntheticEmail(nextEmail))
              fail(400, "Add an email before removing your mobile number.");
            nextPhone = null;
            phoneVerified = 0;
          } else {
            const normalized = normalizePhoneE164(data.phone);
            if (!normalized)
              fail(400, "Enter a valid mobile number with country code.");
            if (normalized !== user.phone) {
              if (await one("SELECT id FROM users WHERE phone=? AND id<>?", normalized, user.id))
                fail(409, "That mobile number is already linked to another account.");
              nextPhone = normalized;
              phoneVerified = 0;
            }
          }
        }
        let dob = user.dob;
        if (data.dob !== undefined) {
          if (data.dob === "" || data.dob === null) dob = null;
          else if (computeAgeFromDob(data.dob) === null)
            fail(400, "Enter a valid date of birth (age 13–120).");
          else dob = data.dob;
        }
        let gender = user.gender;
        if (data.gender !== undefined) {
          if (data.gender === "" || data.gender === null) gender = null;
          else if (!genderOptions.map((g) => g.id).includes(data.gender))
            fail(400, "Choose a valid gender option.");
          else gender = data.gender;
        }
        const specialty =
          user.role === "specialist" && data.specialty !== undefined
            ? text(data.specialty, 60, "Specialty")
            : user.specialty;
        const bio =
          data.bio !== undefined
            ? optionalText(data.bio, 300, "Bio")
            : user.bio;
        const avatarVal = validateAvatarUrl(data.avatarUrl);
        const nextAvatar =
          avatarVal === undefined ? user.avatar_url || null : avatarVal;
        const notificationsSilent =
          typeof data.notificationsSilent === "boolean"
            ? data.notificationsSilent
              ? 1
              : 0
            : user.notifications_silent;
        const publicKey =
          typeof data.publicKey === "string" && data.publicKey.length <= 120
            ? data.publicKey.trim() || user.public_key
            : user.public_key;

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
        const nextUntil = discoverable
          ? data.discoverable === true || data.mood !== undefined
            ? clock() + DAY_MS
            : user.discover_until
          : 0;

        await run(
          `UPDATE users
           SET name=?,email=?,email_verified=?,phone=?,phone_verified=?,dob=?,gender=?,
               specialty=?,bio=?,avatar_url=?,notifications_silent=?,public_key=?,mood=?,discover_until=?
           WHERE id=?`,
          name,
          nextEmail,
          emailVerified,
          nextPhone,
          phoneVerified,
          dob,
          gender,
          specialty,
          bio,
          nextAvatar,
          notificationsSilent,
          publicKey,
          nextMood,
          nextUntil,
          user.id,
        );
        return send(
          200,
          meUser(await one("SELECT * FROM users WHERE id=?", user.id)),
        );
      }

      if (path === "/api/me/verify/send" && req.method === "POST") {
        limit(`verify:${user.id}`, 8, 3600000);
        const data = await body(req);
        const channel = data.channel === "sms" ? "sms" : "email";
        const destination =
          channel === "sms"
            ? user.phone
            : isSyntheticEmail(user.email)
              ? null
              : user.email;
        if (!destination)
          fail(400, `Add a ${channel === "sms" ? "mobile number" : "email address"} to your profile first.`);
        return send(
          200,
          await createAndDeliverOtp({
            user,
            channel,
            destination,
            purpose: "verify",
          }),
        );
      }

      if (path === "/api/me/verify/confirm" && req.method === "POST") {
        const data = await body(req);
        const channel = data.channel === "sms" ? "sms" : "email";
        const code = text(data.code, 10, "Verification code").replace(/\s/g, "");
        const otpRow = await one(
          `SELECT * FROM verification_codes
           WHERE user_id=? AND channel=? AND purpose='verify' AND consumed=0 AND expires_at>?
           ORDER BY created DESC LIMIT 1`,
          user.id,
          channel,
          clock(),
        );
        if (!otpRow || otpRow.attempts >= 5)
          fail(400, "Invalid or expired verification code.");
        if (otpRow.code_hash !== hash(`${user.id}:verify:${code}`)) {
          await run(
            "UPDATE verification_codes SET attempts=attempts+1 WHERE id=?",
            otpRow.id,
          );
          fail(400, "Incorrect verification code.");
        }
        await run("UPDATE verification_codes SET consumed=1 WHERE id=?", otpRow.id);
        await run(
          channel === "sms"
            ? "UPDATE users SET phone_verified=1 WHERE id=?"
            : "UPDATE users SET email_verified=1 WHERE id=?",
          user.id,
        );
        await notifyUser(user.id, {
          kind: "security",
          title: "Email verified",
          body: "Your email address is now verified for account recovery and updates.",
          refType: "security",
          refId: user.id,
        });
        return send(
          200,
          meUser(await one("SELECT * FROM users WHERE id=?", user.id)),
        );
      }

      if (path === "/api/guide/apply" && req.method === "POST") {
        const data = await body(req, 6_000_000);
        const fullName = text(data.fullName || user.name, 80, "Full name");
        const specialty = text(data.specialty, 60, "Specialty");
        const licenseNumber = text(
          data.licenseNumber,
          80,
          "Registration / license number",
        );
        const bio = optionalText(data.bio, 300, "Bio");
        const uploaded = validateDocUpload(
          data.docData,
          data.docMime,
          data.docName,
        );
        const now = clock();
        const existing = await one(
          "SELECT id FROM guide_applications WHERE user_id=?",
          user.id,
        );
        if (existing) {
          await run(
            `UPDATE guide_applications
             SET full_name=?,specialty=?,license_number=?,bio=?,doc_name=?,doc_mime=?,doc_data=?,
                 status='pending',admin_note=NULL,submitted_at=?,reviewed_at=NULL
             WHERE user_id=?`,
            fullName,
            specialty,
            licenseNumber,
            bio,
            uploaded.docName,
            uploaded.docMime,
            uploaded.docData,
            now,
            user.id,
          );
        } else {
          await run(
            `INSERT INTO guide_applications(
               id,user_id,full_name,specialty,license_number,bio,doc_name,doc_mime,doc_data,status,submitted_at
             ) VALUES(?,?,?,?,?,?,?,?,?,'pending',?)`,
            randomUUID(),
            user.id,
            fullName,
            specialty,
            licenseNumber,
            bio,
            uploaded.docName,
            uploaded.docMime,
            uploaded.docData,
            now,
          );
        }
        await run(
          "UPDATE users SET role='specialist',specialty=?,bio=?,license_number=?,verification_status='pending',is_verified_guide=0,verification_note=NULL WHERE id=?",
          specialty,
          bio,
          licenseNumber,
          user.id,
        );
        await notifyUser(user.id, {
          kind: "guide_review",
          title: "Guide application submitted",
          body: "An admin will review your uploaded credential document shortly.",
          refType: "guide_chat",
          refId: user.id,
        });
        await notifyAdmins({
          kind: "guide_application",
          title: "Guide Credential Uploaded",
          body: `${fullName} (${specialty}) submitted credentials for verification.`,
          linkTab: "guides",
          refId: user.id,
        });
        return send(
          201,
          meUser(await one("SELECT * FROM users WHERE id=?", user.id)),
        );
      }

      // --- User ↔ Admin Guide Verification Chat (with image & doc attachments) ---
      if (path === "/api/guide/messages" && req.method === "GET") {
        const appRow = await one(
          "SELECT id, full_name, specialty, license_number, status, admin_note, doc_name, submitted_at, reviewed_at FROM guide_applications WHERE user_id=?",
          user.id,
        );
        if (!appRow) {
          return send(200, { application: null, messages: [] });
        }
        const rows = await all(
          `SELECT id, sender_role, sender_name, body, attachment_name, attachment_mime, created,
                  CASE WHEN attachment_data IS NOT NULL AND attachment_data != '' THEN 1 ELSE 0 END AS has_attachment
           FROM guide_messages WHERE user_id=? ORDER BY created ASC LIMIT 200`,
          user.id,
        );
        return send(200, {
          application: {
            id: appRow.id,
            fullName: appRow.full_name,
            specialty: appRow.specialty,
            licenseNumber: appRow.license_number,
            status: appRow.status,
            adminNote: appRow.admin_note,
            docName: appRow.doc_name,
            submittedAt: appRow.submitted_at,
            reviewedAt: appRow.reviewed_at,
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
      }

      if (path === "/api/guide/messages" && req.method === "POST") {
        limit(`guideMsg:${user.id}`, 30, 3600000);
        const appRow = await one(
          "SELECT id, full_name, status FROM guide_applications WHERE user_id=?",
          user.id,
        );
        if (!appRow)
          fail(404, "Submit a Guide application before messaging the review team.");
        const data = await body(req, 6_000_000);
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
        await run(
          `INSERT INTO guide_messages(
             id,application_id,user_id,sender_role,sender_name,body,attachment_name,attachment_mime,attachment_data,created
           ) VALUES(?,?,?,'user',?,?,?,?,?,?)`,
          id,
          appRow.id,
          user.id,
          user.name,
          msgText || (att ? `Attached ${att.attachmentName}` : ""),
          att?.attachmentName || null,
          att?.attachmentMime || null,
          att?.attachmentData || null,
          now,
        );
        await notifyAdmins({
          kind: "guide_message",
          title: `Guide chat reply: ${appRow.full_name}`,
          body: (msgText || `Sent attachment: ${att?.attachmentName || "file"}`).slice(0, 180),
          linkTab: "guides",
          refId: user.id,
        });
        return send(201, {
          message: {
            id,
            senderRole: "user",
            senderName: user.name,
            body: msgText || (att ? `Attached ${att.attachmentName}` : ""),
            hasAttachment: Boolean(att),
            attachmentName: att?.attachmentName || null,
            attachmentMime: att?.attachmentMime || null,
            created: now,
          },
        });
      }

      const userGuideAttMatch = path.match(
        /^\/api\/guide\/messages\/([a-f0-9-]{36})\/attachment$/,
      );
      if (userGuideAttMatch && req.method === "GET") {
        const msg = await one(
          "SELECT attachment_name, attachment_mime, attachment_data FROM guide_messages WHERE id=? AND user_id=?",
          userGuideAttMatch[1],
          user.id,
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
        return;
      }

      if (path === "/api/me" && req.method === "DELETE") {
        await run("DELETE FROM users WHERE id=?", user.id);
        await run(
          "DELETE FROM rooms WHERE NOT EXISTS(SELECT 1 FROM room_members rm WHERE rm.room_id=rooms.id)",
        );
        return send(200, { deleted: true });
      }

      // --- Push Tokens & Inbox Notifications ---
      if (path === "/api/push-token" && req.method === "POST") {
        const data = await body(req);
        const pushToken = text(data.token, 200, "Push token");
        const platform = optionalText(data.platform, 20, "Platform");
        await run(
          `INSERT INTO push_tokens(token,user_id,platform,updated_at) VALUES(?,?,?,?)
           ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id, platform=excluded.platform, updated_at=excluded.updated_at`,
          pushToken,
          user.id,
          platform,
          clock(),
        );
        return send(200, { registered: true });
      }

      if (path === "/api/push-token" && req.method === "DELETE") {
        const data = await body(req);
        if (typeof data.token === "string" && data.token) {
          await run(
            "DELETE FROM push_tokens WHERE token=? AND user_id=?",
            data.token,
            user.id,
          );
        }
        return send(200, { removed: true });
      }

      if (path === "/api/notifications" && req.method === "GET") {
        const rows = await all(
          "SELECT * FROM notifications WHERE user_id=? ORDER BY created DESC LIMIT 60",
          user.id,
        );
        const unread = (
          await one(
            "SELECT COUNT(*) AS c FROM notifications WHERE user_id=? AND is_read=0",
            user.id,
          )
        ).c;
        return send(200, {
          unreadCount: unread,
          silent: Boolean(user.notifications_silent),
          notifications: rows.map((n) => ({
            id: n.id,
            kind: n.kind,
            title: n.title,
            body: n.body,
            refType: n.ref_type,
            refId: n.ref_id,
            isRead: Boolean(n.is_read),
            created: n.created,
          })),
        });
      }

      if (path === "/api/notifications/read" && req.method === "POST") {
        const data = await body(req);
        if (data.all === true) {
          await run(
            "UPDATE notifications SET is_read=1 WHERE user_id=?",
            user.id,
          );
        } else if (typeof data.id === "string" && data.id) {
          await run(
            "UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?",
            data.id,
            user.id,
          );
        }
        return send(200, { ok: true });
      }

      if (path === "/api/notifications" && req.method === "DELETE") {
        await run("DELETE FROM notifications WHERE user_id=?", user.id);
        return send(200, { cleared: true });
      }

      // --- Customer Support Tickets ---
      if (path === "/api/support/tickets" && req.method === "GET") {
        const rows = await all(
          "SELECT * FROM support_tickets WHERE user_id=? ORDER BY updated_at DESC LIMIT 50",
          user.id,
        );
        return send(200, {
          tickets: rows.map((t) => ({
            id: t.id,
            category: t.category,
            subject: t.subject,
            body: t.body,
            status: t.status,
            adminReply: t.admin_reply,
            created: t.created,
            updatedAt: t.updated_at,
          })),
        });
      }

      if (path === "/api/support/tickets" && req.method === "POST") {
        limit(`ticket:${user.id}`, 8, 3600000);
        const data = await body(req);
        const category = ALLOWED_TICKET_CATEGORIES.includes(data.category)
          ? data.category
          : "other";
        const subject = text(data.subject, 100, "Subject");
        const msgBody = text(data.body, 2000, "Message");
        const id = randomUUID();
        const now = clock();
        await run(
          "INSERT INTO support_tickets(id,user_id,category,subject,body,status,created,updated_at) VALUES(?,?,?,?,?,'open',?,?)",
          id,
          user.id,
          category,
          subject,
          msgBody,
          now,
          now,
        );
        await notifyAdmins({
          kind: "support_ticket",
          title: `New Support Ticket: ${subject}`,
          body: `${user.name} (${category}): ${msgBody.slice(0, 140)}`,
          linkTab: "tickets",
          refId: id,
        });
        return send(201, { id, status: "open" });
      }

      // --- Moxie Companion Wellness Chatbot (Community) ---
      if (path === "/api/companion" && req.method === "POST") {
        limit(`companion:${user.id}`, 40, 60000);
        const data = await body(req, 32768);
        const msg = text(data.message, 1200, "Message");
        const history = Array.isArray(data.history)
          ? data.history.slice(-10).filter((h) => h && typeof h.text === "string")
          : [];
        const mood = typeof data.mood === "string" && Object.hasOwn(musicByMood, data.mood) ? data.mood : null;
        return send(
          200,
          await generateCompanionReply({
            message: msg,
            history,
            mood,
            user: {
              id: user.id,
              name: user.name,
              role: user.role,
              specialty: user.specialty,
              isVerifiedGuide: Boolean(user.is_verified_guide),
            },
          }),
        );
      }

      // --- Ephemeral Chat Typing Indicators ---
      if (path === "/api/typing" && req.method === "POST") {
        const data = await body(req);
        const scope = ["connection", "room", "circle"].includes(data.scope) ? data.scope : null;
        const targetId = optionalText(data.targetId, 64, "Target");
        if (!scope || !targetId) fail(400, "Invalid typing scope.");
        const key = `${scope}:${targetId}`;
        let bucket = typingState.get(key);
        if (!bucket) {
          bucket = new Map();
          typingState.set(key, bucket);
        }
        if (data.typing === false) bucket.delete(user.id);
        else bucket.set(user.id, { name: user.name, until: clock() + 5000 });
        return send(200, { ok: true });
      }

      if (path === "/api/typing" && req.method === "GET") {
        const scope = url.searchParams.get("scope");
        const targetId = url.searchParams.get("targetId");
        if (!scope || !targetId) return send(200, { typing: [] });
        const typing = pruneTyping(`${scope}:${targetId}`).filter((t) => t.id !== user.id);
        return send(200, { typing });
      }

      // --- Smart Auto-Sorted FAQ & Guidance Search ---
      if (path === "/api/faqs" && req.method === "GET") {
        const q = (url.searchParams.get("q") || "").trim();
        const moodFilter = url.searchParams.get("mood");
        const guidesRows = await all(
          `SELECT g.*, c.title AS circle_title, c.mood_tag,
                  u.name AS author_name, u.specialty AS author_specialty, u.is_verified_guide AS author_verified
           FROM circle_guides g
           JOIN circles c ON c.id=g.circle_id
           JOIN users u ON u.id=g.author_id
           ${moodFilter && moodFilter !== "all" ? "WHERE c.mood_tag=?" : ""}
           ORDER BY g.pinned DESC, g.created DESC LIMIT 200`,
          ...(moodFilter && moodFilter !== "all" ? [moodFilter] : []),
        );

        const qnaRows = await all(
          `SELECT m.id, m.circle_id, m.body, m.created, c.title AS circle_title, c.mood_tag,
                  u.name AS sender_name, u.role, u.is_verified_guide
           FROM circle_messages m
           JOIN circles c ON c.id=m.circle_id
           JOIN users u ON u.id=m.sender_id
           WHERE m.body LIKE '%?%'
           ${moodFilter && moodFilter !== "all" ? "AND c.mood_tag=?" : ""}
           ORDER BY m.id DESC LIMIT 100`,
          ...(moodFilter && moodFilter !== "all" ? [moodFilter] : []),
        );

        const items = [];
        for (const g of guidesRows) {
          const category = inferCategory(`${g.title} ${g.body}`, g.mood_tag);
          items.push({
            id: `guide-${g.id}`,
            source: "guide",
            kind: g.kind || "guidance",
            circleId: g.circle_id,
            circleTitle: g.circle_title,
            moodTag: g.mood_tag,
            category,
            title: g.title,
            body: g.body,
            mediaUrl: g.media_url || null,
            keywords: g.keywords || extractKeywords(g.title, g.body, category),
            pinned: Boolean(g.pinned),
            authorName: g.author_name,
            authorSpecialty: g.author_specialty,
            created: g.created,
          });
        }

        // Pair recent questions with the next Guide reply in the same Circle
        for (const m of qnaRows) {
          const reply = await one(
            `SELECT r.body, u.name AS author_name, u.specialty AS author_specialty
             FROM circle_messages r JOIN users u ON u.id=r.sender_id
             WHERE r.circle_id=? AND r.id>? AND u.is_verified_guide=1
             ORDER BY r.id ASC LIMIT 1`,
            m.circle_id,
            m.id,
          );
          if (!reply) continue;
          const category = inferCategory(`${m.body} ${reply.body}`, m.mood_tag);
          items.push({
            id: `qa-${m.id}`,
            source: "qa",
            kind: "faq",
            circleId: m.circle_id,
            circleTitle: m.circle_title,
            moodTag: m.mood_tag,
            category,
            title: m.body.slice(0, 140),
            body: reply.body,
            mediaUrl: null,
            keywords: extractKeywords(m.body, reply.body, category),
            pinned: false,
            authorName: reply.author_name,
            authorSpecialty: reply.author_specialty,
            created: m.created,
          });
        }

        const scored = items
          .map((item) => ({
            ...item,
            score: q ? scoreFaqMatch(q, item) : item.pinned ? 10 : 1,
          }))
          .filter((item) => !q || item.score >= 1.2)
          .sort(
            (a, b) =>
              b.score - a.score ||
              Number(b.pinned) - Number(a.pinned) ||
              b.created - a.created,
          )
          .slice(0, 60);

        const categories = [...new Set(items.map((i) => i.category))].sort();
        return send(200, { query: q, categories, items: scored });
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
        const result = await connect(user.id, invite.user_id, user.name);
        await run("DELETE FROM invites WHERE code_hash=?", hash(code));
        return send(201, result);
      }

      if (path === "/api/peers" && req.method === "GET") {
        if (user.discover_until <= clock()) return send(200, { peers: [] });
        const peers = await all(
          `SELECT u.id,u.name,u.role,u.specialty,u.bio,u.is_verified_guide,u.verification_status,u.public_key,u.avatar_url FROM users u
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
        return send(201, await connect(user.id, target.id, user.name));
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
            "SELECT id,name,role,specialty,bio,is_verified_guide,verification_status,public_key,avatar_url FROM users WHERE id=?",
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
          await notifyUser(row.sender, {
            kind: "peer_accepted",
            title: "Peer request accepted",
            body: `${user.name} accepted your 1-on-1 connection.`,
            refType: "connection",
            refId: row.id,
          });
          return send(200, { accepted: true });
        }
        if (!action[2] && req.method === "DELETE") {
          await run("DELETE FROM connections WHERE id=?", row.id);
          return send(200, { removed: true });
        }
        if (action[2] === "messages" && req.method === "GET") {
          const messages = (
            await all(
              "SELECT id,sender,body,encrypted,created FROM messages WHERE connection_id=? ORDER BY id DESC LIMIT 100",
              row.id,
            )
          )
            .reverse()
            .map((m) => ({
              id: m.id,
              sender: m.sender,
              body: m.body,
              encrypted: Boolean(m.encrypted),
              created: m.created,
            }));
          return send(200, { messages });
        }
        if (action[2] === "messages" && req.method === "POST") {
          limit(`message:${user.id}`, 30, 60000);
          const data = await body(req);
          const isEncrypted = data.encrypted === true ? 1 : 0;
          const message = text(data.body, 4000, "Message");
          const result = await run(
            "INSERT INTO messages(connection_id,sender,body,encrypted,created) VALUES(?,?,?,?,?)",
            row.id,
            user.id,
            message,
            isEncrypted,
            clock(),
          );
          const recipient = row.sender === user.id ? row.recipient : row.sender;
          await notifyUser(recipient, {
            kind: "peer_message",
            title: `New message from ${user.name}`,
            body: isEncrypted
              ? "Encrypted message — open chat to read."
              : message.slice(0, 120),
            refType: "connection",
            refId: row.id,
          });
          return send(201, { id: Number(result.lastInsertRowid) });
        }
      }

      if (
        (path === "/api/blocks" || path === "/api/reports") &&
        req.method === "POST"
      ) {
        const data = await body(req);
        const id = text(data.peerId, 36, "Peer");
        if (id === user.id || !(await one("SELECT id FROM users WHERE id=?", id)))
          fail(404, "Person unavailable.");
        if (
          !(await one(
            "SELECT id FROM connections WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)",
            user.id,
            id,
            id,
            user.id,
          ))
        )
          fail(403, "No connection with this person.");
        if (path === "/api/reports") {
          const reason = text(data.reason, 500, "Report reason");
          const repId = randomUUID();
          await run(
            "INSERT INTO reports VALUES(?,?,?,?,?)",
            repId,
            user.id,
            id,
            reason,
            clock(),
          );
          await notifyAdmins({
            kind: "report",
            title: "Safety Report Submitted",
            body: `${user.name} reported a connection: ${reason.slice(0, 120)}`,
            linkTab: "reports",
            refId: repId,
          });
        }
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
        if (!isApprovedGuide(user)) {
          fail(
            403,
            user.role === "specialist" && user.verification_status === "pending"
              ? "Your Guide credentials are pending admin review."
              : "Only verified Specialist Guides can create Circles.",
          );
        }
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
            ? (
                await all(
                  `SELECT g.*, u.name AS author_name, u.specialty AS author_specialty, u.is_verified_guide AS author_verified
                   FROM circle_guides g JOIN users u ON u.id=g.author_id
                   WHERE g.circle_id=? ORDER BY g.pinned DESC, g.created DESC LIMIT 60`,
                  circleId,
                )
              ).map(formatGuideRow)
            : [];
          const messages = isMember
            ? (
                await all(
                  `SELECT m.id, m.sender_id, m.body, m.created, u.name, u.role, u.specialty, u.is_verified_guide
                   FROM circle_messages m JOIN users u ON u.id=m.sender_id
                   WHERE m.circle_id=?
                     AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker=? AND b.blocked=m.sender_id) OR (b.blocker=m.sender_id AND b.blocked=?))
                   ORDER BY m.id DESC LIMIT 100`,
                  circleId,
                  user.id,
                  user.id,
                )
              )
                .reverse()
                .map((m) => ({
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
          const result = await run(
            "INSERT OR IGNORE INTO circle_members(circle_id,user_id,joined_at) VALUES(?,?,?)",
            circleId,
            user.id,
            clock(),
          );
          if (result.changes > 0 && circleRow.creator_id !== user.id) {
            await notifyUser(circleRow.creator_id, {
              kind: "circle_join",
              title: "New Circle member",
              body: `${user.name} joined "${circleRow.title}".`,
              refType: "circle",
              refId: circleId,
            });
          }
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
          const guides = (
            await all(
              `SELECT g.*, u.name AS author_name, u.specialty AS author_specialty, u.is_verified_guide AS author_verified
               FROM circle_guides g JOIN users u ON u.id=g.author_id
               WHERE g.circle_id=? ORDER BY g.pinned DESC, g.created DESC LIMIT 60`,
              circleId,
            )
          ).map(formatGuideRow);
          return send(200, { guides });
        }

        if (sub === "guides" && !guideId && req.method === "POST") {
          if (!isCreator || !isApprovedGuide(user))
            fail(403, "Only the verified Circle Guide can post here.");
          const data = await body(req, 6_000_000);
          const kind = ALLOWED_GUIDE_KINDS.includes(data.kind)
            ? data.kind
            : "guidance";
          const title = text(data.title, 120, "Post title");
          const content = text(data.body, 3000, "Description / guidance");
          const mediaUrl =
            kind === "video" || kind === "image"
              ? validateMediaUrl(data.mediaUrl, kind)
              : null;
          if ((kind === "video" || kind === "image") && !mediaUrl)
            fail(400, `Add a ${kind} upload or link.`);
          const mediaMime = optionalText(data.mediaMime, 80, "Media type");
          const pinned = data.pinned === true ? 1 : 0;
          const keywords = extractKeywords(title, content, circleRow.mood_tag);
          const id = randomUUID();
          const now = clock();
          await run(
            `INSERT INTO circle_guides(id,circle_id,author_id,kind,title,body,media_url,media_mime,keywords,pinned,created)
             VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
            id,
            circleId,
            user.id,
            kind,
            title,
            content,
            mediaUrl,
            mediaMime,
            keywords,
            pinned,
            now,
          );
          const circleMembers = await all(
            "SELECT user_id FROM circle_members WHERE circle_id=? AND user_id!=?",
            circleId,
            user.id,
          );
          for (const cm of circleMembers) {
            void notifyUser(cm.user_id, {
              kind: "circle_guide",
              title: `New ${kind} in ${circleRow.title}`,
              body: `${user.name} shared "${title}"`,
              refType: "circle",
              refId: circleId,
            });
          }
          return send(201, {
            guide: {
              id,
              kind,
              title,
              body: content,
              mediaUrl,
              mediaMime,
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
          const messages = (
            await all(
              `SELECT m.id, m.sender_id, m.body, m.created, u.name, u.role, u.specialty, u.is_verified_guide
               FROM circle_messages m JOIN users u ON u.id=m.sender_id
               WHERE m.circle_id=?
                 AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker=? AND b.blocked=m.sender_id) OR (b.blocker=m.sender_id AND b.blocked=?))
               ORDER BY m.id DESC LIMIT 100`,
              circleId,
              user.id,
              user.id,
            )
          )
            .reverse()
            .map((m) => ({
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
          if (circleRow.creator_id !== user.id) {
            await notifyUser(circleRow.creator_id, {
              kind: "circle_message",
              title: `New question in ${circleRow.title}`,
              body: `${user.name}: ${message.slice(0, 120)}`,
              refType: "circle",
              refId: circleId,
            });
          }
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
          const memberCount = (
            await one(
              "SELECT COUNT(*) AS count FROM room_members WHERE room_id=?",
              row.id,
            )
          ).count;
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
          const members = await all(
            "SELECT user_id FROM room_members WHERE room_id=?",
            openMatch.row.id,
          );
          await run(
            "INSERT OR IGNORE INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)",
            openMatch.row.id,
            user.id,
            clock(),
          );
          for (const m of members) {
            if (m.user_id !== user.id) {
              await notifyUser(m.user_id, {
                kind: "room_join",
                title: "Someone joined your room",
                body: `${user.name} joined "${openMatch.row.name}".`,
                refType: "room",
                refId: openMatch.row.id,
              });
            }
          }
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
        if (!room) fail(404, "This room code is invalid or expired.");
        const alreadyIn = Boolean(
          await one(
            "SELECT 1 FROM room_members WHERE room_id=? AND user_id=?",
            room.id,
            user.id,
          ),
        );
        if (!alreadyIn) {
          const memberCount = (
            await one(
              "SELECT COUNT(*) AS count FROM room_members WHERE room_id=?",
              room.id,
            )
          ).count;
          if (memberCount >= room.max_members)
            fail(409, "This room is currently full.");
          const members = await all(
            "SELECT user_id FROM room_members WHERE room_id=?",
            room.id,
          );
          await run(
            "INSERT INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)",
            room.id,
            user.id,
            clock(),
          );
          for (const m of members) {
            if (m.user_id !== user.id) {
              await notifyUser(m.user_id, {
                kind: "room_join",
                title: "Someone joined your room",
                body: `${user.name} joined "${room.name}" using your code.`,
                refType: "room",
                refId: room.id,
              });
            }
          }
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
          const remaining = (
            await one(
              "SELECT COUNT(*) AS count FROM room_members WHERE room_id=?",
              roomId,
            )
          ).count;
          let deleted = false;
          if (remaining === 0) {
            await run("DELETE FROM rooms WHERE id=?", roomId);
            deleted = true;
          }
          return send(200, { left: true, deleted });
        }

        if (sub === "messages" && req.method === "GET") {
          if (!isMember) fail(403, "Join this room to view messages.");
          const messages = (
            await all(
              `SELECT m.id, m.sender_id, m.body, m.created, u.name, u.role, u.specialty, u.is_verified_guide
               FROM room_messages m JOIN users u ON u.id=m.sender_id
               WHERE m.room_id=?
                 AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.blocker=? AND b.blocked=m.sender_id) OR (b.blocker=m.sender_id AND b.blocked=?))
               ORDER BY m.id DESC LIMIT 100`,
              roomId,
              user.id,
              user.id,
            )
          )
            .reverse()
            .map((m) => ({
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
          const otherMembers = await all(
            "SELECT user_id FROM room_members WHERE room_id=? AND user_id!=?",
            roomId,
            user.id,
          );
          for (const m of otherMembers) {
            void notifyUser(m.user_id, {
              kind: "room_message",
              title: `New message in ${room.name}`,
              body: `${user.name}: ${message.slice(0, 120)}`,
              refType: "room",
              refId: roomId,
            });
          }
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

  server.requestTimeout = 20000;
  server.headersTimeout = 10000;
  server.on("close", () => void db.close());
  return { server, db, ready };
}
