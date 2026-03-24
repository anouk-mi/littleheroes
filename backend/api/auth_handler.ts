// Auth API: signup and login. Uses PostgreSQL (backend/data/schema.sql) and bcrypt.
declare const require: (id: string) => any;
declare const process: { cwd: () => string; env: Record<string, string | undefined> };

const path = require("path");
const { readRequestBody, sendJson } = require(path.join(process.cwd(), "backend", "utils", "http"));
const { query } = require(path.join(process.cwd(), "backend", "db", "client"));
const bcrypt = require("bcrypt");

const SALT_ROUNDS = 10;
const SESSION_COOKIE = "lh_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

const sessions = new Map<string, { userId: string; email: string }>();

function applyCors(req: any, res: any): void {
  const origin = req.headers?.origin || "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
}

function setSessionCookie(res: any, sessionId: string): void {
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${sessionId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SEC}`
  );
}

function generateSessionId(): string {
  return require("crypto").randomBytes(24).toString("hex");
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  cookieHeader.split(";").forEach((s) => {
    const [key, val] = s.trim().split("=");
    if (key && val) out[key] = val;
  });
  return out;
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function handleSignup(req: any, res: any): Promise<void> {
  applyCors(req, res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const raw = await readRequestBody(req);
  let body: { email?: string; password?: string } = {};
  try {
    body = JSON.parse(raw || "{}");
  } catch {
    sendJson(res, 400, { error: "Invalid JSON" });
    return;
  }
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!email || !password) {
    sendJson(res, 400, { error: "Email and password are required" });
    return;
  }
  if (!emailRegex.test(email)) {
    sendJson(res, 400, { error: "Invalid email format" });
    return;
  }
  if (password.length < 8) {
    sendJson(res, 400, { error: "Password must be at least 8 characters" });
    return;
  }
  try {
    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    await query(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2)",
      [email, hash]
    );
  } catch (err: any) {
    if (err.code === "23505") {
      sendJson(res, 409, { error: "An account with this email already exists" });
      return;
    }
    sendJson(res, 500, { error: "Signup failed. Check DATABASE_URL and that schema.sql was run." });
    return;
  }
  const sessionId = generateSessionId();
  const rows = await query("SELECT id FROM users WHERE email = $1", [email]);
  const userId = String(rows.rows[0]?.id ?? "");
  sessions.set(sessionId, { userId, email });
  setSessionCookie(res, sessionId);
  sendJson(res, 201, { success: true, user: { email } });
}

export async function handleLogin(req: any, res: any): Promise<void> {
  applyCors(req, res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const raw = await readRequestBody(req);
  let body: { email?: string; password?: string } = {};
  try {
    body = JSON.parse(raw || "{}");
  } catch {
    sendJson(res, 400, { error: "Invalid JSON" });
    return;
  }
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!email || !password) {
    sendJson(res, 400, { error: "Email and password are required" });
    return;
  }
  let rows: any;
  try {
    rows = await query("SELECT id, password_hash FROM users WHERE email = $1", [email]);
  } catch {
    sendJson(res, 500, { error: "Login failed. Check database connection." });
    return;
  }
  const row = rows.rows[0];
  if (!row) {
    sendJson(res, 401, { error: "Invalid email or password" });
    return;
  }
  const match = await bcrypt.compare(password, row.password_hash);
  if (!match) {
    sendJson(res, 401, { error: "Invalid email or password" });
    return;
  }
  const sessionId = generateSessionId();
  sessions.set(sessionId, { userId: String(row.id), email });
  setSessionCookie(res, sessionId);
  sendJson(res, 200, { success: true, user: { email } });
}

export async function handleMe(req: any, res: any): Promise<void> {
  applyCors(req, res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }
  const cookieHeader = req.headers?.cookie;
  const cookies = parseCookies(cookieHeader);
  const sessionId = cookies[SESSION_COOKIE];
  if (!sessionId) {
    sendJson(res, 401, { error: "Not logged in" });
    return;
  }
  const session = sessions.get(sessionId);
  if (!session) {
    sendJson(res, 401, { error: "Not logged in" });
    return;
  }
  sendJson(res, 200, { user: { email: session.email } });
}
