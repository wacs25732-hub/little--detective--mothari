import express, { Request, Response, NextFunction } from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import Database from "better-sqlite3";
import nodemailer from "nodemailer";
import Papa from "papaparse";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(express.json({ limit: "4mb" }));

// Basic security headers (no X-Frame-Options so the app still works inside AI Studio previews)
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

// Simple in-memory rate limiter (brute-force protection for login endpoints)
function rateLimit(maxAttempts: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt < now) hits.delete(k);
  }, windowMs).unref();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || "unknown";
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt < now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > maxAttempts) {
      res.setHeader("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ error: "Too many attempts. Please try again later." });
    }
    next();
  };
}
const authLimiter = rateLimit(8, 15 * 60 * 1000);

// Initialize SQLite Database
// Set DATABASE_PATH to a persistent volume in production, otherwise data is lost on restart (/tmp is ephemeral).
const dbPath =
  process.env.DATABASE_PATH ||
  (process.env.NODE_ENV === "production"
    ? path.join("/tmp", "database.sqlite")
    : path.join(process.cwd(), "database.sqlite"));

if (process.env.NODE_ENV === "production" && !fs.existsSync(dbPath)) {
  const sourceDbPath = path.join(process.cwd(), "database.sqlite");
  if (fs.existsSync(sourceDbPath)) {
    fs.copyFileSync(sourceDbPath, dbPath);
  }
  const sourceWalPath = path.join(process.cwd(), "database.sqlite-wal");
  if (fs.existsSync(sourceWalPath)) {
    fs.copyFileSync(sourceWalPath, path.join("/tmp", "database.sqlite-wal"));
  }
  const sourceShmPath = path.join(process.cwd(), "database.sqlite-shm");
  if (fs.existsSync(sourceShmPath)) {
    fs.copyFileSync(sourceShmPath, path.join("/tmp", "database.sqlite-shm"));
  }
}

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS shows (
    id TEXT PRIMARY KEY,
    title TEXT,
    description TEXT,
    coverImage TEXT,
    releaseYear TEXT,
    status TEXT
  );

  CREATE TABLE IF NOT EXISTS episodes (
    id TEXT PRIMARY KEY,
    showId TEXT,
    title TEXT,
    videoUrl TEXT,
    seasonNumber INTEGER,
    episodeNumber INTEGER,
    watchLinks TEXT,
    downloadLinks TEXT,
    FOREIGN KEY(showId) REFERENCES shows(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS news (
    id TEXT PRIMARY KEY,
    title TEXT,
    content TEXT,
    image TEXT,
    date TEXT
  );

  CREATE TABLE IF NOT EXISTS security_settings (
    id TEXT PRIMARY KEY,
    codeHash TEXT,
    recipientEmail TEXT,
    rotationIntervalMinutes INTEGER DEFAULT 1440,
    autoRotateEnabled INTEGER DEFAULT 1,
    lastRotatedAt INTEGER,
    nextRotationAt INTEGER,
    lastEmailStatus TEXT,
    lastEmailError TEXT,
    lastEmailedAt INTEGER
  );

  CREATE TABLE IF NOT EXISTS rotation_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rotatedAt INTEGER NOT NULL,
    reason TEXT NOT NULL,
    recipientEmail TEXT NOT NULL,
    emailStatus TEXT NOT NULL,
    emailError TEXT
  );

  CREATE TABLE IF NOT EXISTS image_library (
    key TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    url TEXT NOT NULL,
    updatedAt INTEGER NOT NULL
  );
`);

const alterStatements = [
  "ALTER TABLE shows ADD COLUMN status TEXT",
  "ALTER TABLE shows ADD COLUMN genres TEXT",
  "ALTER TABLE shows ADD COLUMN imdbRating TEXT",
  "ALTER TABLE episodes ADD COLUMN watchLinks TEXT",
  "ALTER TABLE episodes ADD COLUMN downloadLinks TEXT",
  "ALTER TABLE episodes ADD COLUMN staff TEXT",
  "ALTER TABLE episodes ADD COLUMN description TEXT",
  "ALTER TABLE episodes ADD COLUMN type TEXT",
  "ALTER TABLE episodes ADD COLUMN coverImage TEXT",
  "ALTER TABLE episodes ADD COLUMN duration TEXT",
  "ALTER TABLE episodes ADD COLUMN releaseDate TEXT",
  "ALTER TABLE episodes ADD COLUMN status TEXT DEFAULT 'published'",
  "ALTER TABLE episodes ADD COLUMN adminNotes TEXT",
  "ALTER TABLE episodes ADD COLUMN orderIndex INTEGER DEFAULT 0",
  "ALTER TABLE episodes ADD COLUMN arc TEXT",
];
for (const sql of alterStatements) {
  try {
    db.exec(sql);
  } catch {
    // Column already exists
  }
}

// ============================================================================
// Security, Session Signing & Periodic Code Rotation Helpers
// ============================================================================
// Persisted so admin/moderator sessions survive server restarts (override with SESSION_SECRET env).
function loadSessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const row = db.prepare("SELECT codeHash FROM security_settings WHERE id = 'session_secret'").get() as
    | { codeHash?: string }
    | undefined;
  if (row?.codeHash) return row.codeHash;
  const secret = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT INTO security_settings (id, codeHash, lastRotatedAt) VALUES ('session_secret', ?, ?)").run(
    secret,
    Date.now()
  );
  return secret;
}
const SESSION_SECRET = loadSessionSecret();
const DEFAULT_RECIPIENT_EMAIL = process.env.ROTATION_RECIPIENT_EMAIL || "";
const DEFAULT_INTERVAL_MINUTES = 1440; // 24 hours
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifySecret(plain: string, storedHash: string | null | undefined): boolean {
  if (!plain || !storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyConstantTime(input: string, expected: string): boolean {
  const a = crypto.createHash("sha256").update(input).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

interface SessionPayload {
  role: "admin" | "moderator";
  iat: number;
  exp: number;
}

function signToken(role: "admin" | "moderator"): string {
  const now = Date.now();
  const payload: SessionPayload = {
    role,
    iat: now,
    exp: now + 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!payload.exp || Date.now() > payload.exp) return null;
    if (payload.role !== "admin" && payload.role !== "moderator") return null;
    return payload;
  } catch {
    return null;
  }
}

interface AuthenticatedRequest extends Request {
  authSession?: SessionPayload;
}

function requireRole(allowedRoles: Array<"admin" | "moderator">) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentication required" });
    }
    const token = header.slice(7).trim();
    const session = verifyToken(token);
    if (!session || !allowedRoles.includes(session.role)) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }
    req.authSession = session;
    next();
  };
}

function generateAccessCode(length = 8): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return out;
}

function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function sanitizeUrlInput(val: unknown): string {
  if (typeof val !== "string") return "";
  const trimmed = val.trim();
  if (!trimmed) return "";
  if (/^\s*javascript:/i.test(trimmed)) return "";
  if (trimmed.includes("/src/assets/images/")) return "";
  return trimmed;
}

function getSecurityRow(id: "admin_auth" | "moderator_access"): any {
  return db.prepare("SELECT * FROM security_settings WHERE id = ?").get(id);
}

function ensureModeratorRowDefaults() {
  const existing = getSecurityRow("moderator_access");
  if (!existing) {
    db.prepare(
      `INSERT INTO security_settings (id, codeHash, recipientEmail, rotationIntervalMinutes, autoRotateEnabled, lastRotatedAt, nextRotationAt, lastEmailStatus)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "moderator_access",
      "",
      DEFAULT_RECIPIENT_EMAIL,
      DEFAULT_INTERVAL_MINUTES,
      1,
      null,
      null,
      "pending"
    );
    return getSecurityRow("moderator_access");
  }
  return existing;
}

async function sendRotationEmail(
  recipientEmail: string,
  newCode: string,
  nextRotationAt: number,
  reason: string
): Promise<{ sent: boolean; status: string; error: string | null }> {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      status: "smtp_not_configured",
      error: "SMTP environment variables (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured.",
    };
  }

  try {
    const port = Number(process.env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER;
    const appUrl = process.env.APP_URL ? `${process.env.APP_URL}/#moderator` : "#moderator";
    const nextIso = new Date(nextRotationAt).toUTCString();
    const rotatedIso = new Date().toUTCString();

    const textBody = [
      "Detective Conan Archive — Moderator Room Access Code Update",
      "",
      `Reason: ${reason === "scheduled" ? "Periodic Automatic Rotation" : "Admin Rotation"}`,
      `New Moderator Access Code: ${newCode}`,
      `Rotated At: ${rotatedIso}`,
      `Next Scheduled Rotation: ${nextIso}`,
      `Moderator Room: ${appUrl}`,
      "",
      "The previous access code has been invalidated automatically.",
    ].join("\n");

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; background:#07090E; color:#E2E8F0; padding:24px; border-radius:12px;">
        <h2 style="color:#FFFFFF; margin:0 0 12px;">Detective Conan Archive · Moderator Access Code</h2>
        <p style="color:#94A3B8; font-size:14px; margin:0 0 16px;">
          Your Moderator Room access code has been rotated as part of scheduled security protection.
        </p>
        <div style="background:#0D111A; border:1px solid rgba(255,255,255,0.15); border-radius:10px; padding:16px; text-align:center; margin-bottom:16px;">
          <div style="font-size:12px; color:#F59E0B; margin-bottom:6px;">ACTIVE ACCESS CODE</div>
          <div style="font-size:28px; font-family:monospace; letter-spacing:4px; color:#FFFFFF; font-weight:bold;">${newCode}</div>
        </div>
        <p style="font-size:12px; color:#94A3B8; margin:4px 0;">Rotated: ${rotatedIso}</p>
        <p style="font-size:12px; color:#94A3B8; margin:4px 0;">Next Rotation: ${nextIso}</p>
      </div>
    `;

    await transporter.sendMail({
      from: fromAddress,
      to: recipientEmail,
      subject: "[Detective Conan Archive] Updated Moderator Access Code",
      text: textBody,
      html: htmlBody,
    });

    return { sent: true, status: "sent", error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { sent: false, status: "failed", error: message };
  }
}

let isRotating = false;

async function rotateModeratorCode(reason: "scheduled" | "manual" | "initial") {
  if (isRotating) {
    return null;
  }
  isRotating = true;
  try {
    const row = ensureModeratorRowDefaults();
    const intervalMinutes = Math.max(5, Number(row.rotationIntervalMinutes) || DEFAULT_INTERVAL_MINUTES);
    const recipientEmail = row.recipientEmail || DEFAULT_RECIPIENT_EMAIL;
    const now = Date.now();
    const nextRotationAt = now + intervalMinutes * 60 * 1000;
    const newCode = generateAccessCode(8);
    const codeHash = hashSecret(newCode);

    const emailResult = await sendRotationEmail(recipientEmail, newCode, nextRotationAt, reason);

    db.prepare(
      `UPDATE security_settings
       SET codeHash = ?, lastRotatedAt = ?, nextRotationAt = ?, lastEmailStatus = ?, lastEmailError = ?, lastEmailedAt = ?
       WHERE id = 'moderator_access'`
    ).run(
      codeHash,
      now,
      nextRotationAt,
      emailResult.status,
      emailResult.error,
      emailResult.sent ? now : row.lastEmailedAt || null
    );

    db.prepare(
      `INSERT INTO rotation_logs (rotatedAt, reason, recipientEmail, emailStatus, emailError)
       VALUES (?, ?, ?, ?, ?)`
    ).run(now, reason, recipientEmail, emailResult.status, emailResult.error);

    // Trim logs to latest 25 entries
    db.prepare(
      `DELETE FROM rotation_logs WHERE id NOT IN (SELECT id FROM rotation_logs ORDER BY id DESC LIMIT 25)`
    ).run();

    return {
      newCode,
      lastRotatedAt: now,
      nextRotationAt,
      recipientEmail,
      emailSent: emailResult.sent,
      emailStatus: emailResult.status,
      emailError: emailResult.error,
    };
  } finally {
    isRotating = false;
  }
}

async function checkAndRotateIfDue() {
  const row = ensureModeratorRowDefaults();
  if (
    row.autoRotateEnabled === 1 &&
    row.codeHash &&
    row.nextRotationAt &&
    Date.now() >= Number(row.nextRotationAt)
  ) {
    await rotateModeratorCode("scheduled");
  }
}

// Initialize defaults & start periodic background rotation check (every 60s)
ensureModeratorRowDefaults();
void checkAndRotateIfDue();
const rotationTimer = setInterval(() => {
  void checkAndRotateIfDue();
}, 60_000);
rotationTimer.unref();

// ============================================================================
// Security & Auth API Routes
// ============================================================================
app.get("/api/security/public-status", (_req, res) => {
  const adminEnv = Boolean((process.env.ADMIN_PASSCODE || "").trim());
  const adminRow = getSecurityRow("admin_auth");
  const modRow = ensureModeratorRowDefaults();

  res.json({
    adminConfigured: adminEnv || Boolean(adminRow?.codeHash),
    adminManagedByEnv: adminEnv,
    moderatorConfigured: Boolean(modRow?.codeHash),
    autoRotateEnabled: modRow?.autoRotateEnabled === 1,
    rotationIntervalMinutes: Number(modRow?.rotationIntervalMinutes) || DEFAULT_INTERVAL_MINUTES,
    lastRotatedAt: modRow?.lastRotatedAt || null,
    nextRotationAt: modRow?.nextRotationAt || null,
    smtpConfigured: isSmtpConfigured(),
  });
});

app.post("/api/security/claim-admin", authLimiter, async (req, res) => {
  const adminEnv = (process.env.ADMIN_PASSCODE || "").trim();
  if (adminEnv) {
    return res.status(403).json({ error: "Admin passcode is managed via environment configuration." });
  }

  const password = typeof req.body?.password === "string" ? req.body.password.trim() : "";
  if (password.length < 6) {
    return res.status(400).json({ error: "Admin password must be at least 6 characters." });
  }

  const claimed = db.transaction(() => {
    const existing = getSecurityRow("admin_auth");
    if (existing?.codeHash) {
      return false;
    }
    const hash = hashSecret(password);
    db.prepare(
      `INSERT OR REPLACE INTO security_settings (id, codeHash, lastRotatedAt)
       VALUES ('admin_auth', ?, ?)`
    ).run(hash, Date.now());
    return true;
  })();

  if (!claimed) {
    return res.status(403).json({ error: "Admin password has already been claimed." });
  }

  // Ensure moderator access has an active rotated code upon initial setup
  const modRow = ensureModeratorRowDefaults();
  let initialCodeResult: Awaited<ReturnType<typeof rotateModeratorCode>> = null;
  if (!modRow?.codeHash) {
    initialCodeResult = await rotateModeratorCode("initial");
  }

  const token = signToken("admin");
  res.json({
    token,
    role: "admin",
    initialModeratorCode: initialCodeResult && !initialCodeResult.emailSent ? initialCodeResult.newCode : null,
    emailSent: initialCodeResult?.emailSent || false,
    emailStatus: initialCodeResult?.emailStatus || modRow?.lastEmailStatus || "pending",
  });
});

app.post("/api/security/login-admin", authLimiter, (req, res) => {
  const password = typeof req.body?.password === "string" ? req.body.password.trim() : "";
  if (!password) {
    return res.status(400).json({ error: "Password is required." });
  }

  const adminEnv = (process.env.ADMIN_PASSCODE || "").trim();
  if (adminEnv) {
    if (!verifyConstantTime(password, adminEnv)) {
      return res.status(401).json({ error: "Invalid admin credentials." });
    }
    return res.json({ token: signToken("admin"), role: "admin" });
  }

  const adminRow = getSecurityRow("admin_auth");
  if (!adminRow?.codeHash) {
    return res.status(400).json({ error: "Admin password has not been set up yet." });
  }

  if (!verifySecret(password, adminRow.codeHash)) {
    return res.status(401).json({ error: "Invalid admin credentials." });
  }

  return res.json({ token: signToken("admin"), role: "admin" });
});

app.post("/api/security/login-moderator", authLimiter, async (req, res) => {
  const rawCode = typeof req.body?.code === "string" ? req.body.code.trim().toUpperCase() : "";
  if (!rawCode) {
    return res.status(400).json({ error: "Access code is required." });
  }

  // Always enforce rotation immediately if the active code has expired
  await checkAndRotateIfDue();

  const modRow = ensureModeratorRowDefaults();
  if (!modRow?.codeHash) {
    return res.status(400).json({
      error: "No moderator access code has been issued yet. An administrator must generate or rotate one first.",
    });
  }

  if (!verifySecret(rawCode, modRow.codeHash)) {
    return res.status(401).json({ error: "Invalid or expired moderator access code." });
  }

  return res.json({ token: signToken("moderator"), role: "moderator" });
});

app.get("/api/security/admin/overview", requireRole(["admin"]), (_req, res) => {
  const modRow = ensureModeratorRowDefaults();
  const logs = db
    .prepare("SELECT id, rotatedAt, reason, recipientEmail, emailStatus, emailError FROM rotation_logs ORDER BY id DESC LIMIT 15")
    .all();

  res.json({
    recipientEmail: modRow.recipientEmail || DEFAULT_RECIPIENT_EMAIL,
    rotationIntervalMinutes: Number(modRow.rotationIntervalMinutes) || DEFAULT_INTERVAL_MINUTES,
    autoRotateEnabled: modRow.autoRotateEnabled === 1,
    lastRotatedAt: modRow.lastRotatedAt || null,
    nextRotationAt: modRow.nextRotationAt || null,
    lastEmailStatus: modRow.lastEmailStatus || "pending",
    lastEmailError: modRow.lastEmailError || null,
    lastEmailedAt: modRow.lastEmailedAt || null,
    smtpConfigured: isSmtpConfigured(),
    adminManagedByEnv: Boolean((process.env.ADMIN_PASSCODE || "").trim()),
    logs,
  });
});

app.put("/api/security/admin/config", requireRole(["admin"]), (req, res) => {
  const email = typeof req.body?.recipientEmail === "string" ? req.body.recipientEmail.trim() : "";
  const interval = Number(req.body?.rotationIntervalMinutes);
  const autoRotate = Boolean(req.body?.autoRotateEnabled);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Please provide a valid recipient email address." });
  }
  if (!Number.isFinite(interval) || interval < 5 || interval > 43200) {
    return res.status(400).json({ error: "Rotation interval must be between 5 and 43200 minutes." });
  }

  const row = ensureModeratorRowDefaults();
  const baseTime = row.lastRotatedAt ? Number(row.lastRotatedAt) : Date.now();
  const nextRotationAt = baseTime + Math.round(interval) * 60 * 1000;

  db.prepare(
    `UPDATE security_settings
     SET recipientEmail = ?, rotationIntervalMinutes = ?, autoRotateEnabled = ?, nextRotationAt = ?
     WHERE id = 'moderator_access'`
  ).run(email, Math.round(interval), autoRotate ? 1 : 0, nextRotationAt);

  res.json({
    success: true,
    recipientEmail: email,
    rotationIntervalMinutes: Math.round(interval),
    autoRotateEnabled: autoRotate,
    nextRotationAt,
  });
});

app.post("/api/security/admin/rotate-now", requireRole(["admin"]), async (_req, res) => {
  const result = await rotateModeratorCode("manual");
  if (!result) {
    return res.status(409).json({ error: "Rotation already in progress." });
  }
  res.json({
    success: true,
    lastRotatedAt: result.lastRotatedAt,
    nextRotationAt: result.nextRotationAt,
    recipientEmail: result.recipientEmail,
    emailSent: result.emailSent,
    emailStatus: result.emailStatus,
    emailError: result.emailError,
    generatedCodePreview: result.emailSent ? null : result.newCode,
  });
});

app.put("/api/security/admin/password", requireRole(["admin"]), (req, res) => {
  if ((process.env.ADMIN_PASSCODE || "").trim()) {
    return res.status(400).json({ error: "Admin passcode is controlled by ADMIN_PASSCODE environment variable." });
  }

  const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword.trim() : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword.trim() : "";

  if (newPassword.length < 6) {
    return res.status(400).json({ error: "New password must be at least 6 characters." });
  }

  const adminRow = getSecurityRow("admin_auth");
  if (!adminRow?.codeHash || !verifySecret(currentPassword, adminRow.codeHash)) {
    return res.status(401).json({ error: "Current admin password is incorrect." });
  }

  db.prepare("UPDATE security_settings SET codeHash = ?, lastRotatedAt = ? WHERE id = 'admin_auth'").run(
    hashSecret(newPassword),
    Date.now()
  );

  res.json({ success: true });
});

// ============================================================================
// Moderator & Admin Image Library Routes
// ============================================================================
function normalizeImageKeySlug(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

app.get("/api/images", (_req, res) => {
  try {
    const rows = db
      .prepare("SELECT key, label, url, updatedAt FROM image_library ORDER BY updatedAt DESC")
      .all();
    res.json({ images: rows });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/images", requireRole(["admin", "moderator"]), (req, res) => {
  const key = normalizeImageKeySlug(req.body?.key);
  const label = typeof req.body?.label === "string" ? req.body.label.trim() : "";
  const url = sanitizeUrlInput(req.body?.url);

  if (key.length < 2) {
    return res.status(400).json({ error: "Image key must contain at least 2 valid characters (a-z, 0-9, -, _)." });
  }
  if (!label) {
    return res.status(400).json({ error: "Image label is required." });
  }
  if (!url) {
    return res.status(400).json({ error: "Valid image URL, Google Drive ID, or uploaded image is required." });
  }

  const existing = db.prepare("SELECT key FROM image_library WHERE key = ?").get(key);
  if (existing) {
    return res.status(409).json({ error: "An image with this key already exists. Edit it instead." });
  }

  const updatedAt = Date.now();
  db.prepare("INSERT INTO image_library (key, label, url, updatedAt) VALUES (?, ?, ?, ?)").run(
    key,
    label,
    url,
    updatedAt
  );

  res.json({ success: true, image: { key, label, url, updatedAt } });
});

app.put("/api/images/:key", requireRole(["admin", "moderator"]), (req, res) => {
  const key = normalizeImageKeySlug(req.params.key);
  const label = typeof req.body?.label === "string" ? req.body.label.trim() : "";
  const url = sanitizeUrlInput(req.body?.url);

  if (!key) {
    return res.status(400).json({ error: "Invalid image key." });
  }
  if (!label || !url) {
    return res.status(400).json({ error: "Label and image source are required." });
  }

  const updatedAt = Date.now();
  const result = db
    .prepare("UPDATE image_library SET label = ?, url = ?, updatedAt = ? WHERE key = ?")
    .run(label, url, updatedAt, key);

  if (result.changes === 0) {
    db.prepare("INSERT INTO image_library (key, label, url, updatedAt) VALUES (?, ?, ?, ?)").run(
      key,
      label,
      url,
      updatedAt
    );
  }

  res.json({ success: true, image: { key, label, url, updatedAt } });
});

app.delete("/api/images/:key", requireRole(["admin", "moderator"]), (req, res) => {
  const key = normalizeImageKeySlug(req.params.key);
  db.prepare("DELETE FROM image_library WHERE key = ?").run(key);
  res.json({ success: true });
});

// ============================================================================
// Archive Data & Sync Routes
// ============================================================================
let lastSyncError: string | null = null;

app.get("/api/config", (_req, res) => {
  res.json({
    spreadsheetId: process.env.VITE_SPREADSHEET_ID || "",
    lastSyncError,
  });
});

async function fetchSheetPublicServer(spreadsheetId: string, sheetName: string): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch public sheet: ${res.statusText}`);
  }
  const text = await res.text();
  const parsed = Papa.parse(text, {
    header: false,
    skipEmptyLines: true,
  });
  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error("Failed to parse CSV: " + parsed.errors[0].message);
  }
  return parsed.data as string[][];
}

const safeParseJson = (str: string | null | undefined, fallback: any = []) => {
  if (!str) return fallback;
  try {
    const trimmed = str.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      return JSON.parse(trimmed);
    }
    throw new Error("Not JSON");
  } catch {
    const parts = str
      .split("|")
      .map((p) => p.trim())
      .filter(Boolean);
    const parsedLinks = parts.map((part) => {
      if (part.includes(",")) {
        const idx = part.indexOf(",");
        return {
          quality: part.slice(0, idx).trim(),
          url: part.slice(idx + 1).trim(),
        };
      }
      return { quality: "Link", url: part };
    });
    if (parsedLinks.length > 0) return parsedLinks;
    return fallback;
  }
};

async function forceSyncFromGoogleSheets(spreadsheetId: string) {
  if (!spreadsheetId) return;
  lastSyncError = null;
  try {
    const showsRows = await fetchSheetPublicServer(spreadsheetId, "Shows");
    const episodesRows = await fetchSheetPublicServer(spreadsheetId, "Episodes");

    let newsRows: string[][] = [];
    try {
      newsRows = await fetchSheetPublicServer(spreadsheetId, "News");
    } catch {
      // Optional News sheet
    }

    const hasShowsHeader = showsRows.length > 0 && showsRows[0][0] && showsRows[0][0].toLowerCase() === "id";
    const filteredShowsRows = hasShowsHeader ? showsRows.slice(1) : showsRows;

    if (filteredShowsRows.length === 0 && showsRows.length === 0) {
      return;
    }

    const shows = filteredShowsRows.map((row: string[]) => ({
      id: row[0] || "",
      title: row[1] || "",
      description: row[2] || "",
      coverImage: sanitizeUrlInput(row[3]),
      releaseYear: row[4] || "",
      status: row[5] || "ongoing",
      episodes: [],
    }));

    const hasEpisodesHeader =
      episodesRows.length > 0 && episodesRows[0][0] && episodesRows[0][0].toLowerCase() === "id";
    const filteredEpisodesRows = hasEpisodesHeader ? episodesRows.slice(1) : episodesRows;

    const parsedEpisodes = filteredEpisodesRows.map((row: string[]) => ({
      id: row[0] || "",
      showId: row[1] || "",
      title: row[2] || "",
      link: sanitizeUrlInput(row[3]),
      seasonNumber: parseInt(row[4] || "1", 10),
      episodeNumber: parseInt(row[5] || "1", 10),
      watchLinks: safeParseJson(row[6]),
      downloadLinks: safeParseJson(row[7]),
      staff: row[8] || "",
      description: row[9] || "",
      type: row[10] || "",
    }));

    const mappedShows = shows.map((show) => ({
      ...show,
      episodes: parsedEpisodes
        .filter((ep) => ep.showId === show.id)
        .sort((a, b) => {
          if (a.seasonNumber !== b.seasonNumber) return a.seasonNumber - b.seasonNumber;
          return a.episodeNumber - b.episodeNumber;
        }),
    }));

    const hasNewsHeader = newsRows.length > 0 && newsRows[0][0] && newsRows[0][0].toLowerCase() === "id";
    const filteredNewsRows = hasNewsHeader ? newsRows.slice(1) : newsRows;
    const newsData = filteredNewsRows.map((row: string[]) => ({
      id: row[0] || "",
      title: row[1] || "",
      content: row[2] || "",
      image: sanitizeUrlInput(row[3]),
      date: row[4] || "",
    }));

    const deleteEpisodes = db.prepare("DELETE FROM episodes");
    const deleteShows = db.prepare("DELETE FROM shows");
    const deleteNews = db.prepare("DELETE FROM news");
    const insertShow = db.prepare(
      "INSERT INTO shows (id, title, description, coverImage, releaseYear, status) VALUES (?, ?, ?, ?, ?, ?)"
    );
    const insertEpisode = db.prepare(
      "INSERT INTO episodes (id, showId, title, videoUrl, seasonNumber, episodeNumber, watchLinks, downloadLinks, staff, description, type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const insertNewsItem = db.prepare(
      "INSERT INTO news (id, title, content, image, date) VALUES (?, ?, ?, ?, ?)"
    );

    db.transaction(() => {
      deleteEpisodes.run();
      deleteShows.run();
      deleteNews.run();

      for (const n of newsData) {
        if (!n.id) continue;
        insertNewsItem.run(n.id, n.title, n.content, n.image, n.date);
      }

      for (const s of mappedShows) {
        if (!s.id) continue;
        insertShow.run(s.id, s.title, s.description, s.coverImage, s.releaseYear, s.status);
        for (const ep of s.episodes) {
          if (!ep.id) continue;
          const watchStr = ep.watchLinks ? JSON.stringify(ep.watchLinks) : "[]";
          const downloadStr = ep.downloadLinks ? JSON.stringify(ep.downloadLinks) : "[]";
          insertEpisode.run(
            ep.id,
            s.id,
            ep.title,
            ep.link,
            ep.seasonNumber,
            ep.episodeNumber,
            watchStr,
            downloadStr,
            ep.staff || "",
            ep.description || "",
            ep.type || ""
          );
        }
      }
    })();
  } catch (err: any) {
    console.warn("Server-side sync from Google Sheets failed:", err?.message || String(err));
    lastSyncError = err?.message || String(err);
  }
}

app.post("/api/shows/sync", requireRole(["admin", "moderator"]), (req, res) => {
  const shows = req.body;
  if (!Array.isArray(shows)) {
    return res.status(400).json({ error: "Invalid data format. Expected array." });
  }

  const deleteEpisodes = db.prepare("DELETE FROM episodes");
  const deleteShows = db.prepare("DELETE FROM shows");

  const insertShow = db.prepare(
    "INSERT INTO shows (id, title, description, coverImage, releaseYear, status, genres, imdbRating) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  );

  const insertEpisode = db.prepare(
    "INSERT INTO episodes (id, showId, title, videoUrl, seasonNumber, episodeNumber, watchLinks, downloadLinks, staff, description, type, coverImage, duration, releaseDate, status, adminNotes, orderIndex, arc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );

  const transaction = db.transaction((showsList) => {
    deleteEpisodes.run();
    deleteShows.run();

    for (const s of showsList) {
      if (!s.id) continue;
      const genresStr = Array.isArray(s.genres) ? s.genres.join(",") : s.genres || "";
      insertShow.run(
        s.id,
        s.title || "",
        s.description || "",
        sanitizeUrlInput(s.coverImage),
        s.releaseYear || "",
        s.status || "ongoing",
        genresStr,
        s.imdbRating || ""
      );
      if (s.episodes && Array.isArray(s.episodes)) {
        for (const ep of s.episodes) {
          if (!ep.id) continue;
          const watchStr = ep.watchLinks ? JSON.stringify(ep.watchLinks) : "[]";
          const downloadStr = ep.downloadLinks ? JSON.stringify(ep.downloadLinks) : "[]";
          insertEpisode.run(
            ep.id,
            s.id,
            ep.title || "",
            sanitizeUrlInput(ep.videoUrl || ep.link),
            ep.seasonNumber || 1,
            ep.episodeNumber || 1,
            watchStr,
            downloadStr,
            ep.staff || "",
            ep.description || "",
            ep.type || "",
            sanitizeUrlInput(ep.coverImage),
            ep.duration || "",
            ep.releaseDate || "",
            ep.status || "published",
            ep.adminNotes || "",
            ep.orderIndex || 0,
            ep.arc || ""
          );
        }
      }
    }
  });

  try {
    transaction(shows);
    res.json({ success: true, count: shows.length });
  } catch (err: any) {
    console.error("Failed to sync SQLite database:", err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/news/sync", requireRole(["admin", "moderator"]), (req, res) => {
  const news = req.body;
  if (!Array.isArray(news)) return res.status(400).json({ error: "Expected array" });

  const deleteNews = db.prepare("DELETE FROM news");
  const insertNews = db.prepare(
    "INSERT INTO news (id, title, content, image, date) VALUES (?, ?, ?, ?, ?)"
  );

  const transaction = db.transaction((newsList) => {
    deleteNews.run();
    for (const n of newsList) {
      if (!n.id) continue;
      insertNews.run(n.id, n.title || "", n.content || "", sanitizeUrlInput(n.image), n.date || "");
    }
  });

  try {
    transaction(news);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/shows", async (_req, res) => {
  try {
    let shows = db.prepare("SELECT * FROM shows").all() as any[];
    let news = db.prepare("SELECT * FROM news").all() as any[];
    const spreadsheetId = process.env.VITE_SPREADSHEET_ID || "";

    if (shows.length === 0 && spreadsheetId) {
      await forceSyncFromGoogleSheets(spreadsheetId);
      shows = db.prepare("SELECT * FROM shows").all() as any[];
      news = db.prepare("SELECT * FROM news").all() as any[];
    }

    const episodes = db.prepare("SELECT * FROM episodes").all() as any[];
    const parsedEpisodes = episodes.map((ep) => {
      let watch = [];
      let download = [];
      try {
        watch = ep.watchLinks ? JSON.parse(ep.watchLinks) : [];
      } catch {
        watch = [];
      }
      try {
        download = ep.downloadLinks ? JSON.parse(ep.downloadLinks) : [];
      } catch {
        download = [];
      }

      return {
        ...ep,
        watchLinks: watch,
        downloadLinks: download,
        link: ep.videoUrl || ep.link || "",
        coverImage: sanitizeUrlInput(ep.coverImage),
        duration: ep.duration || "",
        releaseDate: ep.releaseDate || "",
        status: ep.status || "published",
        adminNotes: ep.adminNotes || "",
        orderIndex: ep.orderIndex !== undefined ? ep.orderIndex : 0,
        arc: ep.arc || "",
      };
    });

    const showsWithEpisodes = shows.map((show) => {
      const parsedGenres =
        typeof show.genres === "string"
          ? show.genres
              .split(",")
              .map((g: string) => g.trim())
              .filter(Boolean)
          : show.genres || ["المحقق كونان"];

      return {
        ...show,
        coverImage: sanitizeUrlInput(show.coverImage),
        genres: parsedGenres,
        episodes: parsedEpisodes
          .filter((ep) => ep.showId === show.id)
          .sort((a, b) => {
            if (a.orderIndex !== undefined && b.orderIndex !== undefined && a.orderIndex !== b.orderIndex) {
              return a.orderIndex - b.orderIndex;
            }
            if (a.seasonNumber !== b.seasonNumber) return a.seasonNumber - b.seasonNumber;
            return a.episodeNumber - b.episodeNumber;
          }),
      };
    });

    res.json({ shows: showsWithEpisodes, news });
  } catch (err: any) {
    console.error("Failed to query shows from SQLite database:", err);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/shows", requireRole(["admin"]), (req, res) => {
  const { id, title, description, coverImage, releaseYear, status, genres, imdbRating } = req.body;
  const genresStr = Array.isArray(genres) ? genres.join(",") : genres || "";
  const stmt = db.prepare(
    "INSERT INTO shows (id, title, description, coverImage, releaseYear, status, genres, imdbRating) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  );
  stmt.run(
    id,
    title,
    description,
    sanitizeUrlInput(coverImage),
    releaseYear || null,
    status || null,
    genresStr,
    imdbRating || null
  );
  res.json({ success: true, show: req.body });
});

app.put("/api/shows/:id", requireRole(["admin"]), (req, res) => {
  const { title, description, coverImage, releaseYear, status, genres, imdbRating } = req.body;
  const genresStr = Array.isArray(genres) ? genres.join(",") : genres || "";
  const stmt = db.prepare(
    "UPDATE shows SET title = ?, description = ?, coverImage = ?, releaseYear = ?, status = ?, genres = ?, imdbRating = ? WHERE id = ?"
  );
  stmt.run(
    title,
    description,
    sanitizeUrlInput(coverImage),
    releaseYear || null,
    status || null,
    genresStr,
    imdbRating || null,
    req.params.id
  );
  res.json({ success: true });
});

app.delete("/api/shows/:id", requireRole(["admin"]), (req, res) => {
  const stmt = db.prepare("DELETE FROM shows WHERE id = ?");
  stmt.run(req.params.id);
  res.json({ success: true });
});

app.post("/api/episodes", requireRole(["admin", "moderator"]), (req, res) => {
  const {
    id,
    showId,
    title,
    videoUrl,
    link,
    seasonNumber,
    episodeNumber,
    watchLinks,
    downloadLinks,
    staff,
    description,
    type,
    coverImage,
    duration,
    releaseDate,
    status,
    adminNotes,
    orderIndex,
  } = req.body;
  const url = sanitizeUrlInput(videoUrl || link);
  const watchLinksStr = watchLinks ? JSON.stringify(watchLinks) : null;
  const downloadLinksStr = downloadLinks ? JSON.stringify(downloadLinks) : null;
  const stmt = db.prepare(
    "INSERT INTO episodes (id, showId, title, videoUrl, seasonNumber, episodeNumber, watchLinks, downloadLinks, staff, description, type, coverImage, duration, releaseDate, status, adminNotes, orderIndex) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  stmt.run(
    id,
    showId,
    title,
    url,
    seasonNumber,
    episodeNumber,
    watchLinksStr,
    downloadLinksStr,
    staff || "",
    description || "",
    type || "",
    sanitizeUrlInput(coverImage),
    duration || "",
    releaseDate || "",
    status || "published",
    adminNotes || "",
    orderIndex || 0
  );
  res.json({ success: true, episode: req.body });
});

app.put("/api/episodes/:id", requireRole(["admin", "moderator"]), (req, res) => {
  const {
    title,
    videoUrl,
    link,
    seasonNumber,
    episodeNumber,
    watchLinks,
    downloadLinks,
    staff,
    description,
    type,
    coverImage,
    duration,
    releaseDate,
    status,
    adminNotes,
    orderIndex,
  } = req.body;
  const url = sanitizeUrlInput(videoUrl || link);
  const watchLinksStr = watchLinks ? JSON.stringify(watchLinks) : null;
  const downloadLinksStr = downloadLinks ? JSON.stringify(downloadLinks) : null;
  const stmt = db.prepare(
    "UPDATE episodes SET title = ?, videoUrl = ?, seasonNumber = ?, episodeNumber = ?, watchLinks = ?, downloadLinks = ?, staff = ?, description = ?, type = ?, coverImage = ?, duration = ?, releaseDate = ?, status = ?, adminNotes = ?, orderIndex = ? WHERE id = ?"
  );
  stmt.run(
    title,
    url,
    seasonNumber,
    episodeNumber,
    watchLinksStr,
    downloadLinksStr,
    staff || "",
    description || "",
    type || "",
    sanitizeUrlInput(coverImage),
    duration || "",
    releaseDate || "",
    status || "published",
    adminNotes || "",
    orderIndex || 0,
    req.params.id
  );
  res.json({ success: true });
});

app.delete("/api/episodes/:id", requireRole(["admin"]), (req, res) => {
  const stmt = db.prepare("DELETE FROM episodes WHERE id = ?");
  stmt.run(req.params.id);
  res.json({ success: true });
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use("/assets", express.static(path.join(distPath, "assets"), { maxAge: "30d", immutable: true }));
    app.use(express.static(distPath, { maxAge: "5m" }));
    app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));
    app.get("*all", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error("Unhandled server error:", err);
    res.status(err?.status || 500).json({ error: "Internal server error" });
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log("Server running on port " + PORT);
  });
}

startServer();
