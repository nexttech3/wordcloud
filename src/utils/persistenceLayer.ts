import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Firestore, Timestamp } from "@google-cloud/firestore";
import {
  AppSettingsStore,
  AuthManager,
  buildSavedAnalysisEntity,
  canModifySavedAnalysis,
  canReadSavedAnalysis,
  constantTimeStringCompare,
  entityToSummary,
  ForbiddenError,
  type GeminiConfigPublicStatus,
  hashPasswordScrypt,
  maskApiKey,
  normalizeSavedAnalysisId,
  type PublicUserRecord,
  resolveDefaultDbPath,
  type SavedAnalysisEntity,
  SavedAnalysesStore,
  type StoredUserRecord,
  type UserRole,
  verifyPasswordScrypt,
} from "./authStore";
import type { SavedAnalysisSummary } from "./analysisExport";

export interface StorageStatusInfo {
  backend: "firestore" | "sqlite";
  projectId?: string;
  databaseId?: string;
  isCloudRun: boolean;
}

export interface PersistenceLayer {
  getStorageStatus(): StorageStatusInfo;
  // Auth
  getAuthStatus(): Promise<{
    requiresSetup: boolean;
    hasEnvAdmin: boolean;
    defaultAdminEmailHint: string;
  }>;
  hasEnvAdmin(): boolean;
  requiresInitialSetup(): Promise<boolean>;
  claimInitialAdmin(input: {
    email: string;
    name: string;
    password: string;
  }): Promise<{ token: string; user: PublicUserRecord }>;
  login(input: {
    email: string;
    password: string;
  }): Promise<{ token: string; user: PublicUserRecord }>;
  verifyRawSessionToken(rawToken?: string): Promise<PublicUserRecord | null>;
  verifySessionToken(
    rawBearerHeader?: string
  ): Promise<PublicUserRecord | null>;
  logout(rawBearerHeader?: string, rawCookieToken?: string): Promise<void>;
  listUsers(): Promise<PublicUserRecord[]>;
  createTeamUser(input: {
    email: string;
    name: string;
    password: string;
    role: UserRole;
  }): Promise<PublicUserRecord>;
  updateUserPassword(userId: string, newPassword: string): Promise<void>;
  deleteTeamUser(userId: string, requesterId: string): Promise<void>;
  // Saved Analyses
  listAnalysisSummariesForUser(
    user: PublicUserRecord
  ): Promise<SavedAnalysisSummary[]>;
  listAnalysesForUser(user: PublicUserRecord): Promise<SavedAnalysisEntity[]>;
  getAnalysisById(
    id: string,
    user: PublicUserRecord
  ): Promise<
    | { status: "ok"; analysis: SavedAnalysisEntity }
    | { status: "not_found" }
    | { status: "forbidden" }
  >;
  createAnalysis(
    body: Record<string, unknown>,
    user: PublicUserRecord
  ): Promise<SavedAnalysisEntity>;
  updateAnalysis(
    id: string,
    body: Record<string, unknown>,
    user: PublicUserRecord
  ): Promise<SavedAnalysisEntity | null>;
  deleteAnalysis(
    id: string,
    user: PublicUserRecord
  ): Promise<"deleted" | "not_found" | "forbidden">;
  // Settings
  getEffectiveGeminiApiKey(): Promise<{
    apiKey: string;
    source: "admin-ui" | "env" | "none";
    updatedAt: string | null;
  }>;
  getPublicGeminiConfigStatus(): Promise<GeminiConfigPublicStatus>;
  setGeminiApiKey(rawKey: string): Promise<GeminiConfigPublicStatus>;
  clearGeminiApiKey(): Promise<GeminiConfigPublicStatus>;
  close(): Promise<void>;
}

const DEFAULT_ADMIN_EMAIL = "pedro.resende@tibinvestiga.com.br";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const GEMINI_API_KEY_DOC_ID = "gemini_api_key";

function readFirebaseAppletConfig(): {
  projectId?: string;
  firestoreDatabaseId?: string;
} {
  const candidates = [
    path.resolve(process.cwd(), "firebase-applet-config.json"),
    path.resolve(import.meta.dirname || process.cwd(), "../../firebase-applet-config.json"),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8")) as {
          projectId?: string;
          firestoreDatabaseId?: string;
        };
        return {
          projectId: parsed.projectId?.trim() || undefined,
          firestoreDatabaseId: parsed.firestoreDatabaseId?.trim() || undefined,
        };
      }
    } catch {
      // Ignore malformed config file
    }
  }
  return {};
}

function getEnvAdminEmail(): string {
  return (
    (process.env.ADMIN_EMAIL || "").trim().toLowerCase() ||
    DEFAULT_ADMIN_EMAIL
  );
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || "").trim();
}

function toIsoTimestamp(value: unknown, fallback = new Date().toISOString()): string {
  if (!value) return fallback;
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === "object" && value !== null && "toDate" in value) {
    try {
      const fn = (value as { toDate?: () => Date }).toDate;
      if (typeof fn === "function") return fn().toISOString();
    } catch {
      // Ignore conversion error
    }
  }
  if (typeof value === "string" && value.trim()) {
    return value;
  }
  return fallback;
}

class SqlitePersistenceLayer implements PersistenceLayer {
  private authManager: AuthManager;
  private savedAnalysesStore: SavedAnalysesStore;
  private appSettingsStore: AppSettingsStore;
  private isCloudRun: boolean;

  constructor(dbPath: string, isCloudRun: boolean) {
    this.authManager = new AuthManager(dbPath);
    const db = this.authManager.getDatabase();
    this.savedAnalysesStore = new SavedAnalysesStore(db);
    this.appSettingsStore = new AppSettingsStore(db);
    this.isCloudRun = isCloudRun;
  }

  public getStorageStatus(): StorageStatusInfo {
    return {
      backend: "sqlite",
      isCloudRun: this.isCloudRun,
    };
  }

  public async getAuthStatus() {
    return this.authManager.getAuthStatus();
  }

  public hasEnvAdmin(): boolean {
    return this.authManager.hasEnvAdmin();
  }

  public async requiresInitialSetup(): Promise<boolean> {
    return this.authManager.requiresInitialSetup();
  }

  public async claimInitialAdmin(input: {
    email: string;
    name: string;
    password: string;
  }) {
    return this.authManager.claimInitialAdmin(input);
  }

  public async login(input: { email: string; password: string }) {
    return this.authManager.login(input);
  }

  public async verifyRawSessionToken(rawToken?: string) {
    return this.authManager.verifyRawSessionToken(rawToken);
  }

  public async verifySessionToken(rawBearerHeader?: string) {
    return this.authManager.verifySessionToken(rawBearerHeader);
  }

  public async logout(rawBearerHeader?: string, rawCookieToken?: string) {
    this.authManager.logout(rawBearerHeader, rawCookieToken);
  }

  public async listUsers() {
    return this.authManager.listUsers();
  }

  public async createTeamUser(input: {
    email: string;
    name: string;
    password: string;
    role: UserRole;
  }) {
    return this.authManager.createTeamUser(input);
  }

  public async updateUserPassword(userId: string, newPassword: string) {
    this.authManager.updateUserPassword(userId, newPassword);
  }

  public async deleteTeamUser(userId: string, requesterId: string) {
    this.authManager.deleteTeamUser(userId, requesterId);
  }

  public async listAnalysisSummariesForUser(user: PublicUserRecord) {
    return this.savedAnalysesStore.listAnalysisSummariesForUser(user);
  }

  public async listAnalysesForUser(user: PublicUserRecord) {
    return this.savedAnalysesStore.listAnalysesForUser(user);
  }

  public async getAnalysisById(id: string, user: PublicUserRecord) {
    return this.savedAnalysesStore.getAnalysisById(id, user);
  }

  public async createAnalysis(
    body: Record<string, unknown>,
    user: PublicUserRecord
  ) {
    return this.savedAnalysesStore.upsertAnalysis(body, user);
  }

  public async updateAnalysis(
    id: string,
    body: Record<string, unknown>,
    user: PublicUserRecord
  ) {
    return this.savedAnalysesStore.updateAnalysis(id, body, user);
  }

  public async deleteAnalysis(id: string, user: PublicUserRecord) {
    return this.savedAnalysesStore.deleteAnalysis(id, user);
  }

  public async getEffectiveGeminiApiKey() {
    return this.appSettingsStore.getEffectiveGeminiApiKey();
  }

  public async getPublicGeminiConfigStatus() {
    return this.appSettingsStore.getPublicGeminiConfigStatus();
  }

  public async setGeminiApiKey(rawKey: string) {
    return this.appSettingsStore.setGeminiApiKey(rawKey);
  }

  public async clearGeminiApiKey() {
    return this.appSettingsStore.clearGeminiApiKey();
  }

  public async close(): Promise<void> {
    this.authManager.close();
  }
}

class FirestorePersistenceLayer implements PersistenceLayer {
  private firestore: Firestore;
  private projectId?: string;
  private databaseId?: string;
  private isCloudRun: boolean;

  constructor(
    firestore: Firestore,
    options: { projectId?: string; databaseId?: string; isCloudRun: boolean }
  ) {
    this.firestore = firestore;
    this.projectId = options.projectId;
    this.databaseId = options.databaseId;
    this.isCloudRun = options.isCloudRun;
  }

  private usersCol() {
    return this.firestore.collection("appUsers");
  }

  private sessionsCol() {
    return this.firestore.collection("appSessions");
  }

  private analysesCol() {
    return this.firestore.collection("savedAnalyses");
  }

  private settingsCol() {
    return this.firestore.collection("appSettings");
  }

  public getStorageStatus(): StorageStatusInfo {
    return {
      backend: "firestore",
      projectId: this.projectId,
      databaseId: this.databaseId,
      isCloudRun: this.isCloudRun,
    };
  }

  public hasEnvAdmin(): boolean {
    return getEnvAdminPassword().length > 0;
  }

  private toPublicUser(u: StoredUserRecord): PublicUserRecord {
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role === "admin" ? "admin" : "analyst",
      createdAt: u.createdAt,
      source: u.source,
    };
  }

  private async getClaimedAdmin(): Promise<StoredUserRecord | null> {
    const primarySnap = await this.usersCol().doc("admin-primary").get();
    if (primarySnap.exists) {
      return primarySnap.data() as StoredUserRecord;
    }
    const querySnap = await this.usersCol()
      .where("source", "==", "claimed")
      .limit(1)
      .get();
    if (querySnap.empty) return null;
    return querySnap.docs[0].data() as StoredUserRecord;
  }

  public async requiresInitialSetup(): Promise<boolean> {
    if (this.hasEnvAdmin()) return false;
    const claimed = await this.getClaimedAdmin();
    return claimed === null;
  }

  public async getAuthStatus() {
    return {
      requiresSetup: await this.requiresInitialSetup(),
      hasEnvAdmin: this.hasEnvAdmin(),
      defaultAdminEmailHint: getEnvAdminEmail(),
    };
  }

  private async createSession(user: PublicUserRecord): Promise<string> {
    const token = crypto.randomBytes(32).toString("hex");
    await this.sessionsCol().doc(token).set({
      token,
      userId: user.id,
      user,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });
    return token;
  }

  public async claimInitialAdmin(input: {
    email: string;
    name: string;
    password: string;
  }) {
    if (!(await this.requiresInitialSetup())) {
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

    await this.usersCol().doc(adminRecord.id).set(adminRecord);
    const publicUser = this.toPublicUser(adminRecord);
    const token = await this.createSession(publicUser);
    return { token, user: publicUser };
  }

  public async login(input: { email: string; password: string }) {
    const email = (input.email || "").trim().toLowerCase();
    const password = input.password || "";

    if (!email || !password) {
      throw new Error("Informe seu e-mail e senha.");
    }

    const envPass = getEnvAdminPassword();
    if (envPass) {
      const envEmail = getEnvAdminEmail();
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
        const token = await this.createSession(envAdminUser);
        return { token, user: envAdminUser };
      }
    } else {
      const claimed = await this.getClaimedAdmin();
      if (
        claimed &&
        claimed.email === email &&
        verifyPasswordScrypt(password, claimed.salt, claimed.passwordHash)
      ) {
        const publicUser = this.toPublicUser(claimed);
        const token = await this.createSession(publicUser);
        return { token, user: publicUser };
      }
    }

    const snap = await this.usersCol()
      .where("email", "==", email)
      .limit(5)
      .get();
    for (const docSnap of snap.docs) {
      const candidate = docSnap.data() as StoredUserRecord;
      if (
        candidate.source === "team" &&
        verifyPasswordScrypt(password, candidate.salt, candidate.passwordHash)
      ) {
        const publicUser = this.toPublicUser(candidate);
        const token = await this.createSession(publicUser);
        return { token, user: publicUser };
      }
    }

    throw new Error("Credenciais inválidas. Verifique seu e-mail e senha.");
  }

  public async verifyRawSessionToken(
    rawToken?: string
  ): Promise<PublicUserRecord | null> {
    if (!rawToken || typeof rawToken !== "string") return null;
    const match = rawToken.trim().match(/^([a-f0-9]{64})$/i);
    if (!match) return null;
    const token = match[1].toLowerCase();

    const snap = await this.sessionsCol().doc(token).get();
    if (!snap.exists) return null;
    const data = snap.data() as {
      user?: PublicUserRecord;
      expiresAt?: number;
    };
    if (!data || Date.now() > Number(data.expiresAt || 0)) {
      await this.sessionsCol().doc(token).delete().catch(() => undefined);
      return null;
    }
    return data.user || null;
  }

  public async verifySessionToken(
    rawBearerHeader?: string
  ): Promise<PublicUserRecord | null> {
    if (!rawBearerHeader || typeof rawBearerHeader !== "string") return null;
    const match = rawBearerHeader.match(/^Bearer\s+([a-f0-9]{64})$/i);
    if (!match) return null;
    return this.verifyRawSessionToken(match[1]);
  }

  public async logout(
    rawBearerHeader?: string,
    rawCookieToken?: string
  ): Promise<void> {
    const deletes: Promise<unknown>[] = [];
    if (rawBearerHeader) {
      const match = rawBearerHeader.match(/^Bearer\s+([a-f0-9]{64})$/i);
      if (match) {
        deletes.push(this.sessionsCol().doc(match[1].toLowerCase()).delete());
      }
    }
    if (rawCookieToken) {
      const match = rawCookieToken.trim().match(/^([a-f0-9]{64})$/i);
      if (match) {
        deletes.push(this.sessionsCol().doc(match[1].toLowerCase()).delete());
      }
    }
    await Promise.allSettled(deletes);
  }

  private async revokeUserSessions(userId: string): Promise<void> {
    const snap = await this.sessionsCol()
      .where("userId", "==", userId)
      .get();
    if (snap.empty) return;
    await Promise.allSettled(snap.docs.map((d) => d.ref.delete()));
  }

  public async listUsers(): Promise<PublicUserRecord[]> {
    const result: PublicUserRecord[] = [];
    if (this.hasEnvAdmin()) {
      result.push({
        id: "admin-env",
        email: getEnvAdminEmail(),
        name: "Administrador Master (Secrets)",
        role: "admin",
        createdAt: new Date().toISOString(),
        source: "env",
      });
    } else {
      const claimed = await this.getClaimedAdmin();
      if (claimed) result.push(this.toPublicUser(claimed));
    }

    const snap = await this.usersCol()
      .where("source", "==", "team")
      .get();
    const teamUsers = snap.docs
      .map((d) => this.toPublicUser(d.data() as StoredUserRecord))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    return [...result, ...teamUsers];
  }

  public async createTeamUser(input: {
    email: string;
    name: string;
    password: string;
    role: UserRole;
  }): Promise<PublicUserRecord> {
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

    const existingUsers = await this.listUsers();
    if (existingUsers.some((u) => u.email === email)) {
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

    await this.usersCol().doc(id).set(newUser);
    return this.toPublicUser(newUser);
  }

  public async updateUserPassword(
    userId: string,
    newPassword: string
  ): Promise<void> {
    if (!newPassword || newPassword.length < 8) {
      throw new Error("A nova senha deve ter pelo menos 8 caracteres.");
    }
    if (userId === "admin-env") {
      throw new Error(
        "A senha do Administrador Master é gerenciada via variável ADMIN_PASSWORD em Settings > Secrets."
      );
    }

    const ref = this.usersCol().doc(userId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new Error("Usuário não encontrado.");
    }

    const { salt, hash } = hashPasswordScrypt(newPassword);
    await ref.update({ salt, passwordHash: hash });
    await this.revokeUserSessions(userId);
  }

  public async deleteTeamUser(
    userId: string,
    requesterId: string
  ): Promise<void> {
    if (userId === requesterId) {
      throw new Error("Você não pode remover sua própria conta ativa.");
    }
    if (userId === "admin-env" || userId === "admin-primary") {
      throw new Error(
        "A conta do administrador principal não pode ser removida."
      );
    }

    const ref = this.usersCol().doc(userId);
    const snap = await ref.get();
    const data = snap.data() as StoredUserRecord | undefined;
    if (!snap.exists || data?.source !== "team") {
      throw new Error("Usuário não encontrado.");
    }

    await ref.delete();
    await this.revokeUserSessions(userId);
  }

  private docToEntity(
    id: string,
    data: Record<string, unknown>
  ): SavedAnalysisEntity {
    const createdAt = toIsoTimestamp(data.createdAt);
    const updatedAt = toIsoTimestamp(data.updatedAt, createdAt);
    return {
      id,
      title: String(data.title || "Análise de Pesquisa"),
      surveyQuestion: String(data.surveyQuestion || ""),
      executiveSummary: String(data.executiveSummary || ""),
      analyticalReport: String(data.analyticalReport || ""),
      sourceLabel: String(data.sourceLabel || "Pesquisa Aberta"),
      totalWordsRaw: Number(data.totalWordsRaw) || 0,
      totalConnectorsRemoved: Number(data.totalConnectorsRemoved) || 0,
      ...(typeof data.totalRespondents === "number"
        ? { totalRespondents: data.totalRespondents }
        : {}),
      clusters: Array.isArray(data.clusters) ? data.clusters : [],
      ...(data.designConfig && typeof data.designConfig === "object"
        ? { designConfig: data.designConfig as Record<string, unknown> }
        : {}),
      tags: Array.isArray(data.tags)
        ? data.tags.map((t) => String(t))
        : [],
      ...(typeof data.step1Reflection === "string"
        ? { step1Reflection: data.step1Reflection }
        : {}),
      ...(data.sourceMode === "interactions-2step" ||
      data.sourceMode === "antigravity-sandbox"
        ? { sourceMode: data.sourceMode }
        : {}),
      visibility: data.visibility === "private" ? "private" : "team",
      authorId: String(data.authorId || ""),
      authorName: String(data.authorName || "Analista"),
      createdAt,
      updatedAt,
    };
  }

  public async listAnalysesForUser(
    user: PublicUserRecord
  ): Promise<SavedAnalysisEntity[]> {
    const merged = new Map<string, SavedAnalysisEntity>();

    if (user.role === "admin") {
      const snap = await this.analysesCol().limit(200).get();
      for (const docSnap of snap.docs) {
        merged.set(
          docSnap.id,
          this.docToEntity(docSnap.id, docSnap.data())
        );
      }
    } else {
      const [teamSnap, mineSnap] = await Promise.all([
        this.analysesCol()
          .where("visibility", "==", "team")
          .limit(150)
          .get(),
        this.analysesCol()
          .where("authorId", "==", user.id)
          .limit(150)
          .get(),
      ]);
      for (const docSnap of [...teamSnap.docs, ...mineSnap.docs]) {
        merged.set(
          docSnap.id,
          this.docToEntity(docSnap.id, docSnap.data())
        );
      }
    }

    return Array.from(merged.values()).sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    );
  }

  public async listAnalysisSummariesForUser(
    user: PublicUserRecord
  ): Promise<SavedAnalysisSummary[]> {
    const all = await this.listAnalysesForUser(user);
    return all.map(entityToSummary);
  }

  public async getAnalysisById(
    id: string,
    user: PublicUserRecord
  ): Promise<
    | { status: "ok"; analysis: SavedAnalysisEntity }
    | { status: "not_found" }
    | { status: "forbidden" }
  > {
    const safeId = normalizeSavedAnalysisId(id);
    const snap = await this.analysesCol().doc(safeId).get();
    if (!snap.exists) return { status: "not_found" };
    const entity = this.docToEntity(snap.id, snap.data() || {});
    if (!canReadSavedAnalysis(entity, user)) {
      return { status: "forbidden" };
    }
    return { status: "ok", analysis: entity };
  }

  public async createAnalysis(
    body: Record<string, unknown>,
    user: PublicUserRecord
  ): Promise<SavedAnalysisEntity> {
    const id = normalizeSavedAnalysisId(body.id);
    const ref = this.analysesCol().doc(id);
    const snap = await ref.get();

    let existing: SavedAnalysisEntity | null = null;
    if (snap.exists) {
      existing = this.docToEntity(snap.id, snap.data() || {});
      if (!canModifySavedAnalysis(existing, user)) {
        throw new ForbiddenError(
          "Apenas o autor ou um administrador pode alterar esta análise."
        );
      }
    }

    const record = buildSavedAnalysisEntity(id, body, user, existing);
    await ref.set(record);
    return record;
  }

  public async updateAnalysis(
    id: string,
    body: Record<string, unknown>,
    user: PublicUserRecord
  ): Promise<SavedAnalysisEntity | null> {
    const safeId = normalizeSavedAnalysisId(id);
    const ref = this.analysesCol().doc(safeId);
    const snap = await ref.get();
    if (!snap.exists) return null;

    const existing = this.docToEntity(snap.id, snap.data() || {});
    if (!canModifySavedAnalysis(existing, user)) {
      throw new ForbiddenError(
        "Apenas o autor ou um administrador pode alterar esta análise."
      );
    }

    const record = buildSavedAnalysisEntity(safeId, body, user, existing);
    await ref.set(record);
    return record;
  }

  public async deleteAnalysis(
    id: string,
    user: PublicUserRecord
  ): Promise<"deleted" | "not_found" | "forbidden"> {
    const safeId = normalizeSavedAnalysisId(id);
    const ref = this.analysesCol().doc(safeId);
    const snap = await ref.get();
    if (!snap.exists) return "not_found";

    const existing = this.docToEntity(snap.id, snap.data() || {});
    if (!canModifySavedAnalysis(existing, user)) {
      return "forbidden";
    }

    await ref.delete();
    return "deleted";
  }

  public async getEffectiveGeminiApiKey() {
    const snap = await this.settingsCol().doc(GEMINI_API_KEY_DOC_ID).get();
    const data = snap.exists
      ? (snap.data() as { value?: string; updatedAt?: unknown })
      : undefined;
    const storedVal = String(data?.value || "").trim();
    if (storedVal) {
      return {
        apiKey: storedVal,
        source: "admin-ui" as const,
        updatedAt: data?.updatedAt ? toIsoTimestamp(data.updatedAt) : null,
      };
    }

    const envVal = (process.env.GEMINI_API_KEY || "").trim();
    if (envVal) {
      return {
        apiKey: envVal,
        source: "env" as const,
        updatedAt: null,
      };
    }

    return {
      apiKey: "",
      source: "none" as const,
      updatedAt: null,
    };
  }

  public async getPublicGeminiConfigStatus(): Promise<GeminiConfigPublicStatus> {
    const effective = await this.getEffectiveGeminiApiKey();
    const envConfigured = Boolean((process.env.GEMINI_API_KEY || "").trim());
    return {
      configured: effective.source !== "none",
      source: effective.source,
      maskedKey: effective.apiKey ? maskApiKey(effective.apiKey) : null,
      updatedAt: effective.updatedAt,
      envConfigured,
    };
  }

  public async setGeminiApiKey(
    rawKey: string
  ): Promise<GeminiConfigPublicStatus> {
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

    await this.settingsCol().doc(GEMINI_API_KEY_DOC_ID).set({
      value: trimmed,
      updatedAt: new Date().toISOString(),
    });
    return this.getPublicGeminiConfigStatus();
  }

  public async clearGeminiApiKey(): Promise<GeminiConfigPublicStatus> {
    await this.settingsCol().doc(GEMINI_API_KEY_DOC_ID).delete();
    return this.getPublicGeminiConfigStatus();
  }

  public async close(): Promise<void> {
    await this.firestore.terminate().catch(() => undefined);
  }
}

export async function createPersistenceLayer(
  dbPathOverride?: string
): Promise<PersistenceLayer> {
  const isCloudRun = Boolean(process.env.K_SERVICE);
  const backendPref = (process.env.PERSISTENCE_BACKEND || "auto")
    .trim()
    .toLowerCase();
  const firestoreEnabledEnv = (process.env.FIRESTORE_ENABLED || "")
    .trim()
    .toLowerCase();

  const shouldForceSqlite =
    backendPref === "sqlite" || firestoreEnabledEnv === "false";
  const shouldTryFirestore =
    !shouldForceSqlite &&
    (backendPref === "firestore" ||
      firestoreEnabledEnv === "true" ||
      isCloudRun ||
      Boolean((process.env.GOOGLE_APPLICATION_CREDENTIALS || "").trim()));

  if (shouldTryFirestore) {
    const fileCfg = readFirebaseAppletConfig();
    const projectId =
      (process.env.FIREBASE_PROJECT_ID || "").trim() ||
      (process.env.GOOGLE_CLOUD_PROJECT || "").trim() ||
      fileCfg.projectId;
    const databaseId =
      (process.env.FIRESTORE_DATABASE_ID || "").trim() ||
      fileCfg.firestoreDatabaseId ||
      "(default)";

    try {
      const firestore = new Firestore({
        ...(projectId ? { projectId } : {}),
        ...(databaseId ? { databaseId } : {}),
        ignoreUndefinedProperties: true,
      });

      await Promise.race([
        firestore.collection("appSettings").limit(1).get(),
        new Promise((_, reject) =>
          setTimeout(
            () =>
              reject(
                new Error(
                  "Timeout (6s) ao validar conectividade com Google Cloud Firestore."
                )
              ),
            6000
          )
        ),
      ]);

      return new FirestorePersistenceLayer(firestore, {
        projectId,
        databaseId,
        isCloudRun,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[Persistência] Não foi possível conectar ao Google Cloud Firestore (projeto=${projectId || "auto"}, db=${databaseId}): ${msg}. ` +
          `No Google Cloud Run, garanta que a Service Account do serviço possua a permissão IAM "Cloud Datastore User" (roles/datastore.user). Usando fallback SQLite.`
      );
    }
  }

  return new SqlitePersistenceLayer(
    dbPathOverride || resolveDefaultDbPath(),
    isCloudRun
  );
}
