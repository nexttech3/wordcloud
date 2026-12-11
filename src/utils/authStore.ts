import crypto from "crypto";
import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import {
  sanitizeTags,
  type SavedAnalysisRecord,
  type SavedAnalysisSummary,
  toSavedAnalysisSummary,
} from "./analysisExport";
import type { CloudDesignConfig } from "./cloudLayout";
import type { WordCluster } from "./portugueseNlp";

export type UserRole = "admin" | "analyst";

export interface PublicUserRecord {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  source: "env" | "claimed" | "team";
}

export interface StoredUserRecord extends PublicUserRecord {
  salt: string;
  passwordHash: string;
}

export interface SavedAnalysisEntity {
  id: string;
  title: string;
  surveyQuestion: string;
  executiveSummary: string;
  analyticalReport: string;
  sourceLabel: string;
  totalWordsRaw: number;
  totalConnectorsRemoved: number;
  totalRespondents?: number;
  clusters: unknown[];
  designConfig?: CloudDesignConfig | Record<string, unknown>;
  tags?: string[];
  step1Reflection?: string | null;
  sourceMode?: "interactions-2step" | "antigravity-sandbox";
  visibility: "team" | "private";
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export class ForbiddenError extends Error {
  public readonly statusCode = 403;
  constructor(message: string) {
    super(message);
    this.name = "ForbiddenError";
  }
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const DEFAULT_ADMIN_EMAIL = "pedro.resende@tibinvestiga.com.br";

export function resolveDefaultDbPath(): string {
  const dataDir = (process.env.DATA_DIR || "").trim();
  if (dataDir) {
    return path.join(dataDir, "lexiconuvem.db");
  }
  return path.resolve(process.cwd(), ".data", "lexiconuvem.db");
}

function ensurePersistenceSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL,
      source TEXT NOT NULL,
      salt TEXT NOT NULL,
      password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_json TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at
      ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS saved_analyses (
      id TEXT PRIMARY KEY,
      visibility TEXT NOT NULL,
      author_id TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      payload_json TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_saved_analyses_updated_at
      ON saved_analyses(updated_at DESC);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

export function openPersistenceDatabase(
  dbPath: string = resolveDefaultDbPath()
): DatabaseSync {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec("PRAGMA foreign_keys = ON;");
  ensurePersistenceSchema(db);
  return db;
}

export function hashPasswordScrypt(
  password: string,
  existingSalt?: string
): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash: derived };
}

export function verifyPasswordScrypt(
  password: string,
  salt: string,
  expectedHashHex: string
): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function constantTimeStringCompare(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB) && a.length === b.length;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  created_at: string;
  source: string;
  salt: string;
  password_hash: string;
}

function rowToStoredUser(row: UserRow): StoredUserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role === "admin" ? "admin" : "analyst",
    createdAt: row.created_at,
    source:
      row.source === "env"
        ? "env"
        : row.source === "claimed"
          ? "claimed"
          : "team",
    salt: row.salt,
    passwordHash: row.password_hash,
  };
}

export class AuthManager {
  private db: DatabaseSync;
  private ownsDb: boolean;

  constructor(dbOrPath: string | DatabaseSync = resolveDefaultDbPath()) {
    if (typeof dbOrPath === "string") {
      this.db = openPersistenceDatabase(dbOrPath);
      this.ownsDb = true;
    } else {
      this.db = dbOrPath;
      ensurePersistenceSchema(this.db);
      this.ownsDb = false;
    }
  }

  public getDatabase(): DatabaseSync {
    return this.db;
  }

  public close(): void {
    if (this.ownsDb) {
      this.db.close();
    }
  }

  private getEnvAdminPassword(): string {
    return (process.env.ADMIN_PASSWORD || "").trim();
  }

  private getEnvAdminEmail(): string {
    return (
      (process.env.ADMIN_EMAIL || "").trim().toLowerCase() ||
      DEFAULT_ADMIN_EMAIL
    );
  }

  private getClaimedAdmin(): StoredUserRecord | null {
    const row = this.db
      .prepare(
        "SELECT id, email, name, role, created_at, source, salt, password_hash FROM users WHERE id = 'admin-primary' OR source = 'claimed' LIMIT 1"
      )
      .get() as UserRow | undefined;
    return row ? rowToStoredUser(row) : null;
  }

  public hasEnvAdmin(): boolean {
    return this.getEnvAdminPassword().length > 0;
  }

  public requiresInitialSetup(): boolean {
    return !this.hasEnvAdmin() && this.getClaimedAdmin() === null;
  }

  public getAuthStatus() {
    return {
      requiresSetup: this.requiresInitialSetup(),
      hasEnvAdmin: this.hasEnvAdmin(),
      defaultAdminEmailHint: this.getEnvAdminEmail(),
    };
  }

  public claimInitialAdmin(input: {
    email: string;
    name: string;
    password: string;
  }): { token: string; user: PublicUserRecord } {
    if (!this.requiresInitialSetup()) {
      throw new Error(
        "O administrador inicial já foi configurado ou está definido via variável de ambiente."
      );
    }

    const email = (input.email || "").trim().toLowerCase();
    const name = (input.name || "").trim() || "Administrador";
    const password = input.password || "";

    if (!email || !email.includes("@")) {
      throw new Error("Informe um e-mail válido para o administrador.");
    }
    if (password.length < 8) {
      throw new Error("A senha deve ter pelo menos 8 caracteres.");
    }

    const { salt, hash } = hashPasswordScrypt(password);
    const adminRecord: StoredUserRecord = {
      id: "admin-primary",
      email,
      name,
      role: "admin",
      createdAt: new Date().toISOString(),
      source: "claimed",
      salt,
      passwordHash: hash,
    };

    this.db
      .prepare(
        `INSERT INTO users (id, email, name, role, created_at, source, salt, password_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        adminRecord.id,
        adminRecord.email,
        adminRecord.name,
        adminRecord.role,
        adminRecord.createdAt,
        adminRecord.source,
        adminRecord.salt,
        adminRecord.passwordHash
      );

    const publicUser = this.toPublicUser(adminRecord);
    const token = this.createSession(publicUser);
    return { token, user: publicUser };
  }

  public login(input: {
    email: string;
    password: string;
  }): { token: string; user: PublicUserRecord } {
    const email = (input.email || "").trim().toLowerCase();
    const password = input.password || "";

    if (!email || !password) {
      throw new Error("Informe seu e-mail e senha.");
    }

    // 1. Check configured process.env.ADMIN_PASSWORD first (always overrides claimed fallback hash)
    const envPass = this.getEnvAdminPassword();
    if (envPass) {
      const envEmail = this.getEnvAdminEmail();
      if (
        email === envEmail &&
        constantTimeStringCompare(password, envPass)
      ) {
        const envAdminUser: PublicUserRecord = {
          id: "admin-env",
          email: envEmail,
          name: "Administrador Master (Secrets)",
          role: "admin",
          createdAt: new Date().toISOString(),
          source: "env",
        };
        const token = this.createSession(envAdminUser);
        return { token, user: envAdminUser };
      }
    } else {
      const claimed = this.getClaimedAdmin();
      if (claimed && claimed.email === email) {
        if (
          verifyPasswordScrypt(password, claimed.salt, claimed.passwordHash)
        ) {
          const publicUser = this.toPublicUser(claimed);
          const token = this.createSession(publicUser);
          return { token, user: publicUser };
        }
      }
    }

    // 3. Check additional team accounts created in the Admin Module
    const teamRow = this.db
      .prepare(
        "SELECT id, email, name, role, created_at, source, salt, password_hash FROM users WHERE email = ? AND source = 'team' LIMIT 1"
      )
      .get(email) as UserRow | undefined;

    if (teamRow) {
      const teamUser = rowToStoredUser(teamRow);
      if (
        verifyPasswordScrypt(password, teamUser.salt, teamUser.passwordHash)
      ) {
        const publicUser = this.toPublicUser(teamUser);
        const token = this.createSession(publicUser);
        return { token, user: publicUser };
      }
    }

    throw new Error("Credenciais inválidas. Verifique seu e-mail e senha.");
  }

  public verifyRawSessionToken(rawToken?: string): PublicUserRecord | null {
    if (!rawToken || typeof rawToken !== "string") return null;
    const match = rawToken.trim().match(/^([a-f0-9]{64})$/i);
    if (!match) return null;
    const token = match[1].toLowerCase();
    const row = this.db
      .prepare("SELECT user_json, expires_at FROM sessions WHERE token = ?")
      .get(token) as { user_json: string; expires_at: number } | undefined;

    if (!row) return null;
    if (Date.now() > Number(row.expires_at)) {
      this.db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
      return null;
    }

    try {
      return JSON.parse(row.user_json) as PublicUserRecord;
    } catch {
      return null;
    }
  }

  public verifySessionToken(rawBearerHeader?: string): PublicUserRecord | null {
    if (!rawBearerHeader || typeof rawBearerHeader !== "string") return null;
    const match = rawBearerHeader.match(/^Bearer\s+([a-f0-9]{64})$/i);
    if (!match) return null;
    return this.verifyRawSessionToken(match[1]);
  }

  public logout(rawBearerHeader?: string, rawCookieToken?: string): void {
    if (rawBearerHeader) {
      const match = rawBearerHeader.match(/^Bearer\s+([a-f0-9]{64})$/i);
      if (match) {
        this.db
          .prepare("DELETE FROM sessions WHERE token = ?")
          .run(match[1].toLowerCase());
      }
    }
    if (rawCookieToken) {
      const match = rawCookieToken.trim().match(/^([a-f0-9]{64})$/i);
      if (match) {
        this.db
          .prepare("DELETE FROM sessions WHERE token = ?")
          .run(match[1].toLowerCase());
      }
    }
  }

  public listUsers(): PublicUserRecord[] {
    const result: PublicUserRecord[] = [];
    if (this.hasEnvAdmin()) {
      result.push({
        id: "admin-env",
        email: this.getEnvAdminEmail(),
        name: "Administrador Master (Secrets)",
        role: "admin",
        createdAt: new Date().toISOString(),
        source: "env",
      });
    } else {
      const claimed = this.getClaimedAdmin();
      if (claimed) {
        result.push(this.toPublicUser(claimed));
      }
    }

    const rows = this.db
      .prepare(
        "SELECT id, email, name, role, created_at, source, salt, password_hash FROM users WHERE source = 'team' ORDER BY created_at ASC"
      )
      .all() as unknown as UserRow[];

    for (const row of rows) {
      result.push(this.toPublicUser(rowToStoredUser(row)));
    }
    return result;
  }

  public createTeamUser(input: {
    email: string;
    name: string;
    password: string;
    role: UserRole;
  }): PublicUserRecord {
    const email = (input.email || "").trim().toLowerCase();
    const name = (input.name || "").trim();
    const password = input.password || "";
    const role: UserRole = input.role === "admin" ? "admin" : "analyst";

    if (!email || !email.includes("@")) {
      throw new Error("Informe um e-mail válido.");
    }
    if (!name) {
      throw new Error("Informe o nome do usuário.");
    }
    if (password.length < 8) {
      throw new Error("A senha deve ter pelo menos 8 caracteres.");
    }

    const existingEmails = new Set(this.listUsers().map((u) => u.email));
    if (existingEmails.has(email)) {
      throw new Error("Já existe um usuário cadastrado com este e-mail.");
    }

    const id = `user-${crypto.randomBytes(6).toString("hex")}`;
    const { salt, hash } = hashPasswordScrypt(password);
    const newUser: StoredUserRecord = {
      id,
      email,
      name,
      role,
      createdAt: new Date().toISOString(),
      source: "team",
      salt,
      passwordHash: hash,
    };

    this.db
      .prepare(
        `INSERT INTO users (id, email, name, role, created_at, source, salt, password_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        newUser.id,
        newUser.email,
        newUser.name,
        newUser.role,
        newUser.createdAt,
        newUser.source,
        newUser.salt,
        newUser.passwordHash
      );

    return this.toPublicUser(newUser);
  }

  public updateUserPassword(userId: string, newPassword: string): void {
    if (!newPassword || newPassword.length < 8) {
      throw new Error("A nova senha deve ter pelo menos 8 caracteres.");
    }
    if (userId === "admin-env") {
      throw new Error(
        "A senha do Administrador Master é gerenciada via variável ADMIN_PASSWORD em Settings > Secrets."
      );
    }

    const { salt, hash } = hashPasswordScrypt(newPassword);
    const res = this.db
      .prepare("UPDATE users SET salt = ?, password_hash = ? WHERE id = ?")
      .run(salt, hash, userId);

    if (res.changes === 0) {
      throw new Error("Usuário não encontrado.");
    }

    this.revokeUserSessions(userId);
  }

  public deleteTeamUser(userId: string, requesterId: string): void {
    if (userId === requesterId) {
      throw new Error("Você não pode remover sua própria conta ativa.");
    }
    if (userId === "admin-env" || userId === "admin-primary") {
      throw new Error(
        "A conta do administrador principal não pode ser removida."
      );
    }

    const res = this.db
      .prepare("DELETE FROM users WHERE id = ? AND source = 'team'")
      .run(userId);

    if (res.changes === 0) {
      throw new Error("Usuário não encontrado.");
    }

    this.revokeUserSessions(userId);
  }

  private revokeUserSessions(userId: string): void {
    const rows = this.db
      .prepare("SELECT token, user_json FROM sessions")
      .all() as unknown as { token: string; user_json: string }[];

    const delStmt = this.db.prepare("DELETE FROM sessions WHERE token = ?");
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.user_json) as { id?: string };
        if (parsed.id === userId) {
          delStmt.run(row.token);
        }
      } catch {
        // Ignore malformed session entry
      }
    }
  }

  private createSession(user: PublicUserRecord): string {
    const now = Date.now();
    this.db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now);
    const token = crypto.randomBytes(32).toString("hex");
    this.db
      .prepare(
        "INSERT INTO sessions (token, user_json, expires_at) VALUES (?, ?, ?)"
      )
      .run(token, JSON.stringify(user), now + SESSION_TTL_MS);
    return token;
  }

  private toPublicUser(u: StoredUserRecord): PublicUserRecord {
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      createdAt: u.createdAt,
      source: u.source,
    };
  }
}

export function canReadSavedAnalysis(
  analysis: Pick<SavedAnalysisEntity, "visibility" | "authorId">,
  user: PublicUserRecord
): boolean {
  return (
    analysis.visibility === "team" ||
    analysis.authorId === user.id ||
    user.role === "admin"
  );
}

export function canModifySavedAnalysis(
  analysis: Pick<SavedAnalysisEntity, "authorId">,
  user: PublicUserRecord
): boolean {
  return analysis.authorId === user.id || user.role === "admin";
}

export function normalizeSavedAnalysisId(rawId?: unknown): string {
  const cleaned = String(rawId || "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 128);
  return (
    cleaned ||
    `analysis_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`
  );
}

export function buildSavedAnalysisEntity(
  id: string,
  body: Record<string, unknown>,
  user: PublicUserRecord,
  existing: SavedAnalysisEntity | null,
  nowIso = new Date().toISOString()
): SavedAnalysisEntity {
  const rawRespondents = body.totalRespondents;
  const totalRespondents =
    typeof rawRespondents === "number" &&
    Number.isFinite(rawRespondents) &&
    rawRespondents >= 0
      ? Math.round(rawRespondents)
      : existing?.totalRespondents;

  const rawDesign = body.designConfig;
  const designConfig =
    rawDesign && typeof rawDesign === "object" && !Array.isArray(rawDesign)
      ? (rawDesign as Record<string, unknown>)
      : existing?.designConfig;

  const rawTags =
    body.tags !== undefined ? sanitizeTags(body.tags) : existing?.tags ?? [];

  const rawStep1 =
    typeof body.step1Reflection === "string"
      ? body.step1Reflection.trim().slice(0, 4000) || null
      : existing?.step1Reflection ?? null;

  const rawSourceMode =
    body.sourceMode === "interactions-2step" ||
    body.sourceMode === "antigravity-sandbox"
      ? body.sourceMode
      : existing?.sourceMode;

  return {
    id,
    title: String(body.title || existing?.title || "Análise de Pesquisa")
      .trim()
      .slice(0, 160) || "Análise de Pesquisa",
    surveyQuestion: String(
      body.surveyQuestion ?? existing?.surveyQuestion ?? ""
    ).slice(0, 500),
    executiveSummary: String(
      body.executiveSummary ?? existing?.executiveSummary ?? ""
    ).slice(0, 1200),
    analyticalReport: String(
      body.analyticalReport ?? existing?.analyticalReport ?? ""
    ).slice(0, 15000),
    sourceLabel: String(
      body.sourceLabel ?? existing?.sourceLabel ?? "Pesquisa Aberta"
    ).slice(0, 200),
    totalWordsRaw: Math.max(
      0,
      Math.round(Number(body.totalWordsRaw ?? existing?.totalWordsRaw ?? 0) || 0)
    ),
    totalConnectorsRemoved: Math.max(
      0,
      Math.round(
        Number(
          body.totalConnectorsRemoved ?? existing?.totalConnectorsRemoved ?? 0
        ) || 0
      )
    ),
    ...(totalRespondents !== undefined ? { totalRespondents } : {}),
    clusters: Array.isArray(body.clusters)
      ? body.clusters.slice(0, 60)
      : existing?.clusters ?? [],
    ...(designConfig ? { designConfig } : {}),
    tags: rawTags,
    ...(rawStep1 ? { step1Reflection: rawStep1 } : {}),
    ...(rawSourceMode ? { sourceMode: rawSourceMode } : {}),
    visibility:
      body.visibility === "private"
        ? "private"
        : body.visibility === "team"
          ? "team"
          : existing?.visibility || "team",
    authorId: existing ? existing.authorId : user.id,
    authorName: existing
      ? existing.authorName
      : String(body.authorName || user.name || "Analista").slice(0, 120),
    createdAt: existing ? existing.createdAt : nowIso,
    updatedAt: nowIso,
  };
}

export function entityToSummary(
  entity: SavedAnalysisEntity
): SavedAnalysisSummary {
  return toSavedAnalysisSummary({
    ...entity,
    clusters: (entity.clusters || []) as WordCluster[],
    designConfig: entity.designConfig as CloudDesignConfig | undefined,
  } as SavedAnalysisRecord);
}

export class SavedAnalysesStore {
  private db: DatabaseSync;

  constructor(dbOrPath: string | DatabaseSync) {
    if (typeof dbOrPath === "string") {
      this.db = openPersistenceDatabase(dbOrPath);
    } else {
      this.db = dbOrPath;
      ensurePersistenceSchema(this.db);
    }
  }

  public listAnalysesForUser(user: PublicUserRecord): SavedAnalysisEntity[] {
    const rows =
      user.role === "admin"
        ? (this.db
            .prepare(
              "SELECT payload_json FROM saved_analyses ORDER BY updated_at DESC"
            )
            .all() as unknown as { payload_json: string }[])
        : (this.db
            .prepare(
              "SELECT payload_json FROM saved_analyses WHERE visibility = 'team' OR author_id = ? ORDER BY updated_at DESC"
            )
            .all(user.id) as unknown as { payload_json: string }[]);

    const results: SavedAnalysisEntity[] = [];
    for (const row of rows) {
      try {
        results.push(JSON.parse(row.payload_json) as SavedAnalysisEntity);
      } catch {
        // Skip corrupt payload
      }
    }
    return results;
  }

  public listAnalysisSummariesForUser(
    user: PublicUserRecord
  ): SavedAnalysisSummary[] {
    return this.listAnalysesForUser(user).map(entityToSummary);
  }

  public getAnalysisById(
    id: string,
    user: PublicUserRecord
  ):
    | { status: "ok"; analysis: SavedAnalysisEntity }
    | { status: "not_found" }
    | { status: "forbidden" } {
    const row = this.db
      .prepare("SELECT payload_json FROM saved_analyses WHERE id = ?")
      .get(id) as { payload_json: string } | undefined;

    if (!row) return { status: "not_found" };
    try {
      const entity = JSON.parse(row.payload_json) as SavedAnalysisEntity;
      if (!canReadSavedAnalysis(entity, user)) {
        return { status: "forbidden" };
      }
      return { status: "ok", analysis: entity };
    } catch {
      return { status: "not_found" };
    }
  }

  public upsertAnalysis(
    body: Record<string, unknown>,
    user: PublicUserRecord
  ): SavedAnalysisEntity {
    const id = normalizeSavedAnalysisId(body.id);
    const existingRow = this.db
      .prepare("SELECT payload_json FROM saved_analyses WHERE id = ?")
      .get(id) as { payload_json: string } | undefined;

    let existing: SavedAnalysisEntity | null = null;
    if (existingRow) {
      existing = JSON.parse(existingRow.payload_json) as SavedAnalysisEntity;
      if (!canModifySavedAnalysis(existing, user)) {
        throw new ForbiddenError(
          "Apenas o autor ou um administrador pode alterar esta análise."
        );
      }
    }

    const record = buildSavedAnalysisEntity(id, body, user, existing);
    this.saveRecord(record);
    return record;
  }

  public updateAnalysis(
    id: string,
    body: Record<string, unknown>,
    user: PublicUserRecord
  ): SavedAnalysisEntity | null {
    const safeId = normalizeSavedAnalysisId(id);
    const existingRow = this.db
      .prepare("SELECT payload_json FROM saved_analyses WHERE id = ?")
      .get(safeId) as { payload_json: string } | undefined;

    if (!existingRow) return null;

    const existing = JSON.parse(existingRow.payload_json) as SavedAnalysisEntity;
    if (!canModifySavedAnalysis(existing, user)) {
      throw new ForbiddenError(
        "Apenas o autor ou um administrador pode alterar esta análise."
      );
    }

    const record = buildSavedAnalysisEntity(safeId, body, user, existing);
    this.saveRecord(record);
    return record;
  }

  private saveRecord(record: SavedAnalysisEntity): void {
    this.db
      .prepare(
        `INSERT INTO saved_analyses (id, visibility, author_id, updated_at, payload_json)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           visibility = excluded.visibility,
           updated_at = excluded.updated_at,
           payload_json = excluded.payload_json`
      )
      .run(
        record.id,
        record.visibility,
        record.authorId,
        record.updatedAt,
        JSON.stringify(record)
      );
  }

  public deleteAnalysis(
    id: string,
    user: PublicUserRecord
  ): "deleted" | "not_found" | "forbidden" {
    const row = this.db
      .prepare("SELECT author_id FROM saved_analyses WHERE id = ?")
      .get(id) as { author_id: string } | undefined;

    if (!row) return "not_found";
    if (row.author_id !== user.id && user.role !== "admin") {
      return "forbidden";
    }

    this.db.prepare("DELETE FROM saved_analyses WHERE id = ?").run(id);
    return "deleted";
  }
}

export class SlidingWindowRateLimiter {
  private maxAttempts: number;
  private windowMs: number;
  private hits = new Map<string, number[]>();

  constructor(maxAttempts = 10, windowMs = 15 * 60 * 1000) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowMs;
  }

  private prune(key: string, now: number): number[] {
    const cutoff = now - this.windowMs;
    const list = (this.hits.get(key) || []).filter((ts) => ts > cutoff);
    if (list.length === 0) {
      this.hits.delete(key);
    } else {
      this.hits.set(key, list);
    }
    return list;
  }

  public check(
    key: string,
    now = Date.now()
  ): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const list = this.prune(key, now);
    if (list.length >= this.maxAttempts) {
      const oldest = list[0];
      const retryAfterMs = Math.max(1000, oldest + this.windowMs - now);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }
    return {
      allowed: true,
      remaining: this.maxAttempts - list.length,
      retryAfterSeconds: 0,
    };
  }

  public record(key: string, now = Date.now()): void {
    const list = this.prune(key, now);
    list.push(now);
    this.hits.set(key, list);
  }

  public consume(
    key: string,
    now = Date.now()
  ): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const status = this.check(key, now);
    if (!status.allowed) return status;
    this.record(key, now);
    return {
      allowed: true,
      remaining: Math.max(0, status.remaining - 1),
      retryAfterSeconds: 0,
    };
  }

  public reset(key: string): void {
    this.hits.delete(key);
  }
}

export function maskApiKey(rawKey: string): string {
  const trimmed = (rawKey || "").trim();
  if (!trimmed) return "";
  if (trimmed.length < 10) return "••••";
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export interface GeminiConfigPublicStatus {
  configured: boolean;
  source: "admin-ui" | "env" | "none";
  maskedKey: string | null;
  updatedAt: string | null;
  envConfigured: boolean;
}

const GEMINI_API_KEY_SETTING = "gemini_api_key";

export class AppSettingsStore {
  private db: DatabaseSync;

  constructor(dbOrPath: string | DatabaseSync) {
    if (typeof dbOrPath === "string") {
      this.db = openPersistenceDatabase(dbOrPath);
    } else {
      this.db = dbOrPath;
      ensurePersistenceSchema(this.db);
    }
  }

  public getSetting(
    key: string
  ): { value: string; updatedAt: string } | null {
    const row = this.db
      .prepare("SELECT value, updated_at FROM app_settings WHERE key = ?")
      .get(key) as { value: string; updated_at: string } | undefined;
    if (!row) return null;
    return { value: row.value, updatedAt: row.updated_at };
  }

  public setSetting(key: string, value: string): { updatedAt: string } {
    const updatedAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value = excluded.value,
           updated_at = excluded.updated_at`
      )
      .run(key, value, updatedAt);
    return { updatedAt };
  }

  public deleteSetting(key: string): boolean {
    const res = this.db
      .prepare("DELETE FROM app_settings WHERE key = ?")
      .run(key);
    return res.changes > 0;
  }

  public getEffectiveGeminiApiKey(): {
    apiKey: string;
    source: "admin-ui" | "env" | "none";
    updatedAt: string | null;
  } {
    const stored = this.getSetting(GEMINI_API_KEY_SETTING);
    const storedVal = stored?.value.trim() || "";
    if (storedVal) {
      return {
        apiKey: storedVal,
        source: "admin-ui",
        updatedAt: stored?.updatedAt || null,
      };
    }

    const envVal = (process.env.GEMINI_API_KEY || "").trim();
    if (envVal) {
      return {
        apiKey: envVal,
        source: "env",
        updatedAt: null,
      };
    }

    return {
      apiKey: "",
      source: "none",
      updatedAt: null,
    };
  }

  public getPublicGeminiConfigStatus(): GeminiConfigPublicStatus {
    const effective = this.getEffectiveGeminiApiKey();
    const envConfigured = Boolean((process.env.GEMINI_API_KEY || "").trim());
    return {
      configured: effective.source !== "none",
      source: effective.source,
      maskedKey: effective.apiKey ? maskApiKey(effective.apiKey) : null,
      updatedAt: effective.updatedAt,
      envConfigured,
    };
  }

  public setGeminiApiKey(rawKey: string): GeminiConfigPublicStatus {
    const trimmed = (rawKey || "").trim();
    if (trimmed.length < 10) {
      throw new Error(
        "A chave da API Gemini deve ter pelo menos 10 caracteres."
      );
    }
    if (/\s/.test(trimmed)) {
      throw new Error(
        "A chave da API Gemini não pode conter espaços ou quebras de linha."
      );
    }
    this.setSetting(GEMINI_API_KEY_SETTING, trimmed);
    return this.getPublicGeminiConfigStatus();
  }

  public clearGeminiApiKey(): GeminiConfigPublicStatus {
    this.deleteSetting(GEMINI_API_KEY_SETTING);
    return this.getPublicGeminiConfigStatus();
  }
}
