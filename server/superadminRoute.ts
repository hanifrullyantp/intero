import type { Express, Request } from "express";
import jwt from "jsonwebtoken";
import { getJwtSecret, readToken, setAuthCookie } from "./auth.ts";
import { db } from "./db.ts";
import { modelsFromEnv } from "../3d-intero-app/src/ai/gateway.ts";
import {
  checkSuperadminLogin,
  emptyStoredAdmin,
  handleAdminHttp,
  parseStoredAdmin,
  resolveGateway,
  roleFromClaims,
  type StoredAdmin,
} from "../3d-intero-app/src/admin/superadmin.ts";

const SETTINGS_KEY = "superadmin_v1";
let memory: StoredAdmin | null = null;

export function readStoredAdmin(): StoredAdmin {
  if (memory) return memory;
  let stored = emptyStoredAdmin();
  try {
    const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(SETTINGS_KEY) as { value: string } | undefined;
    if (row) stored = parseStoredAdmin(JSON.parse(row.value));
  } catch (error) {
    console.error("superadmin read", (error as Error).message);
  }
  if (!stored.audit.length) {
    const models = modelsFromEnv(process.env);
    stored = { ...stored, settings: { ...stored.settings, models, fallback: { ...models } } };
  }
  memory = stored;
  return memory;
}

function writeStoredAdmin(next: StoredAdmin): void {
  memory = next;
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(SETTINGS_KEY, JSON.stringify(next));
}

export function gatewayOverrides(): ReturnType<typeof resolveGateway> {
  return resolveGateway(readStoredAdmin(), {
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    cipherSecret: getJwtSecret(),
  });
}

function actorOf(req: Request): { role: ReturnType<typeof roleFromClaims>; actor: string } {
  const token = readToken(req);
  if (!token) return { role: "user", actor: "" };
  try {
    const payload = jwt.verify(token, getJwtSecret()) as { sub?: string; role?: unknown };
    return { role: roleFromClaims(payload), actor: typeof payload.sub === "string" ? payload.sub : "superadmin" };
  } catch {
    return { role: "user", actor: "" };
  }
}

export function registerSuperadminRoute(app: Express) {
  app.post("/api/3d/admin/login", (req, res) => {
    const decision = checkSuperadminLogin({
      username: String(req.body?.username || ""),
      password: String(req.body?.password || ""),
      otp: String(req.body?.otp || ""),
      expectUser: process.env.SUPERADMIN_USERNAME || "superadmin",
      expectPassword: process.env.SUPERADMIN_PASSWORD || "",
      otpSecret: process.env.SUPERADMIN_OTP_SECRET || null,
      nowMs: Date.now(),
    });
    if (!decision.ok) {
      res.status(401).json({ error: decision.error });
      return;
    }
    const username = process.env.SUPERADMIN_USERNAME || "superadmin";
    const token = jwt.sign({ sub: username, role: "superadmin" }, getJwtSecret(), { expiresIn: "12h" });
    setAuthCookie(res, token);
    res.json({ ok: true });
  });

  app.use("/api/3d/admin", (req, res) => {
    if (req.method !== "GET" && req.method !== "PUT") {
      res.status(405).json({ error: "Metode tidak didukung." });
      return;
    }
    const { role, actor } = actorOf(req);
    const result = handleAdminHttp({
      method: req.method,
      role,
      actor,
      body: req.body,
      stored: readStoredAdmin(),
      cipherSecret: getJwtSecret(),
      now: new Date().toISOString(),
    });
    if (result.status === 200 && req.method === "PUT") {
      try {
        writeStoredAdmin(result.stored);
      } catch (error) {
        res.status(500).json({ error: (error as Error).message || "Gagal menyimpan." });
        return;
      }
    }
    res.status(result.status).json(result.body);
  });
}
