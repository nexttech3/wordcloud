import "dotenv/config";
import crypto from "crypto";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import { parseAndRepairGeminiJson } from "./src/utils/jsonRepair.ts";
import {
  ForbiddenError,
  type PublicUserRecord,
  SlidingWindowRateLimiter,
} from "./src/utils/authStore.ts";
import {
  parseSurveyCsvOrText,
  splitPastedResponses,
  type SurveyResponseRow,
  verifyAndAuditClusters,
} from "./src/utils/portugueseNlp.ts";
import { createPersistenceLayer } from "./src/utils/persistenceLayer.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_COOKIE_NAME = "lexiconuvem_session";
const SESSION_COOKIE_MAX_AGE_SEC = 12 * 60 * 60;

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return result;
  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function isSecureRequest(req: express.Request): boolean {
  return Boolean(
    req.secure || req.headers["x-forwarded-proto"] === "https"
  );
}

function setSessionCookie(
  req: express.Request,
  res: express.Response,
  token: string
): void {
  const secureFlag = isSecureRequest(req) ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE_SEC}${secureFlag}`
  );
}

function clearSessionCookie(
  req: express.Request,
  res: express.Response
): void {
  const secureFlag = isSecureRequest(req) ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`
  );
}

function getAiClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

interface InteractionStepLike {
  type?: string;
  summary?: { type?: string; text?: string }[];
  content?: { type?: string; text?: string }[];
  code?: string;
  result?: unknown;
  arguments?: unknown;
}

function extractStepText(steps: InteractionStepLike[] | undefined): {
  fullOutput: string;
  thoughts: string[];
  codeCalls: { code: string; output: string; rawOutput: string }[];
} {
  let fullOutput = "";
  const thoughts: string[] = [];
  const codeCalls: { code: string; output: string; rawOutput: string }[] = [];

  if (!Array.isArray(steps)) {
    return { fullOutput, thoughts, codeCalls };
  }

  let lastCodeSnippet = "";

  for (const step of steps) {
    if (step.type === "thought") {
      const thoughtText = Array.isArray(step.summary)
        ? step.summary.map((c) => c.text || "").join("")
        : "";
      if (thoughtText.trim()) {
        thoughts.push(thoughtText.trim());
      }
    } else if (step.type === "code_execution_call") {
      const codeStr =
        typeof step.code === "string"
          ? step.code
          : JSON.stringify(step.arguments || "");
      lastCodeSnippet = codeStr;
    } else if (step.type === "code_execution_result") {
      let outStr = "";
      if (typeof step.result === "string") {
        outStr = step.result;
      } else if (Array.isArray(step.result)) {
        outStr = step.result
          .map((item: { text?: string }) => item?.text || "")
          .join("\n");
      }
      codeCalls.push({
        code: lastCodeSnippet || "# Execução Python no Sandbox",
        output: outStr.slice(0, 600),
        rawOutput: outStr,
      });
      lastCodeSnippet = "";
    } else if (step.type === "model_output") {
      const textParts = Array.isArray(step.content)
        ? step.content
            .filter((c) => c.type === "text" && c.text)
            .map((c) => c.text!)
            .join("")
        : "";
      if (textParts) {
        fullOutput += textParts;
      }
    }
  }

  return { fullOutput, thoughts, codeCalls };
}

async function startServer() {
  const persistence = await createPersistenceLayer();
  const storageStatus = persistence.getStorageStatus();
  console.log(
    `[Persistência] Backend ativo: ${
      storageStatus.backend === "firestore"
        ? `Google Cloud Firestore (projeto=${storageStatus.projectId || "auto"}, db=${storageStatus.databaseId || "(default)"})`
        : "SQLite Local"
    }${storageStatus.isCloudRun ? " [Cloud Run]" : ""}`
  );
  const authRateLimiter = new SlidingWindowRateLimiter(10, 15 * 60 * 1000);

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "15mb" }));

  // Health endpoint for Cloud Run readiness/liveness probes
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      storage: persistence.getStorageStatus(),
    });
  });

  // Global anti-indexing HTTP header so Google and search engines never index the app
  app.use((_req, res, next) => {
    res.setHeader(
      "X-Robots-Tag",
      "noindex, nofollow, noarchive, nosnippet, noimageindex"
    );
    next();
  });

  // Explicit /robots.txt endpoint blocking all search engine crawlers
  app.get("/robots.txt", (_req, res) => {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.send(
      [
        "User-agent: *",
        "Disallow: /",
        "",
        "User-agent: Googlebot",
        "Disallow: /",
        "",
        "User-agent: Googlebot-Image",
        "Disallow: /",
        "",
        "User-agent: AdsBot-Google",
        "Disallow: /",
        "",
      ].join("\n")
    );
  });

  // Authentication helper middlewares (supports Authorization Bearer or HttpOnly cookie)
  const getAuthenticatedUser = async (
    req: express.Request
  ): Promise<PublicUserRecord | null> => {
    const authHeader = req.headers.authorization;
    const fromHeader = await persistence.verifySessionToken(authHeader);
    if (fromHeader) return fromHeader;

    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    return persistence.verifyRawSessionToken(cookieToken);
  };

  const requireAuth: express.RequestHandler = async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({
          error:
            "Sessão expirada ou não autenticada. Faça login para continuar.",
        });
        return;
      }
      (req as express.Request & { user?: PublicUserRecord }).user = user;
      next();
    } catch (err) {
      next(err);
    }
  };

  const requireAdmin: express.RequestHandler = async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        res.status(401).json({
          error:
            "Sessão expirada ou não autenticada. Faça login para continuar.",
        });
        return;
      }
      if (user.role !== "admin") {
        res.status(403).json({
          error: "Acesso restrito a administradores do sistema.",
        });
        return;
      }
      (req as express.Request & { user?: PublicUserRecord }).user = user;
      next();
    } catch (err) {
      next(err);
    }
  };

  /**
   * Authentication & Initial Admin Bootstrap Routes
   */
  app.get("/api/auth/status", async (req, res) => {
    try {
      const [status, user] = await Promise.all([
        persistence.getAuthStatus(),
        getAuthenticatedUser(req),
      ]);
      res.json({
        ...status,
        user,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "Erro ao verificar status de autenticação.",
      });
    }
  });

  app.post("/api/auth/setup-admin", async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const rateKey = `setup:${clientIp}`;
    const limitCheck = authRateLimiter.consume(rateKey);
    if (!limitCheck.allowed) {
      res.setHeader("Retry-After", String(limitCheck.retryAfterSeconds));
      res.status(429).json({
        error: `Muitas tentativas. Aguarde ${limitCheck.retryAfterSeconds}s antes de tentar novamente.`,
      });
      return;
    }

    try {
      const { email, name, password } = req.body || {};
      const result = await persistence.claimInitialAdmin({
        email: String(email || ""),
        name: String(name || ""),
        password: String(password || ""),
      });
      authRateLimiter.reset(rateKey);
      setSessionCookie(req, res, result.token);
      res.json(result);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro ao configurar administrador inicial.";
      res.status(403).json({ error: msg });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const rateKey = `login:${clientIp}`;
    const limitStatus = authRateLimiter.check(rateKey);
    if (!limitStatus.allowed) {
      res.setHeader("Retry-After", String(limitStatus.retryAfterSeconds));
      res.status(429).json({
        error: `Muitas tentativas de login. Aguarde ${limitStatus.retryAfterSeconds}s antes de tentar novamente.`,
      });
      return;
    }

    try {
      const { email, password } = req.body || {};
      const result = await persistence.login({
        email: String(email || ""),
        password: String(password || ""),
      });
      authRateLimiter.reset(rateKey);
      setSessionCookie(req, res, result.token);
      res.json(result);
    } catch (err: unknown) {
      authRateLimiter.record(rateKey);
      const msg =
        err instanceof Error ? err.message : "Credenciais inválidas.";
      res.status(401).json({ error: msg });
    }
  });

  app.post("/api/auth/logout", async (req, res) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    await persistence.logout(
      req.headers.authorization,
      cookies[SESSION_COOKIE_NAME]
    );
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get("/api/auth/me", requireAuth, (req, res) => {
    const user = (req as express.Request & { user?: PublicUserRecord }).user;
    res.json({ user });
  });

  /**
   * Admin Module Routes (Protected by requireAdmin)
   */
  app.get("/api/admin/users", requireAdmin, async (_req, res) => {
    try {
      res.json({
        users: await persistence.listUsers(),
        securityStatus: {
          robotsTxtBlocked: true,
          xRobotsTagNoIndex: true,
          metaRobotsNoIndex: true,
          hasEnvAdminConfigured: persistence.hasEnvAdmin(),
          storageStatus: persistence.getStorageStatus(),
        },
      });
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error ? err.message : "Erro ao listar usuários.",
      });
    }
  });

  app.post("/api/admin/users", requireAdmin, async (req, res) => {
    try {
      const { email, name, password, role } = req.body || {};
      const created = await persistence.createTeamUser({
        email: String(email || ""),
        name: String(name || ""),
        password: String(password || ""),
        role: role === "admin" ? "admin" : "analyst",
      });
      res.status(201).json({ user: created });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Erro ao criar usuário.";
      res.status(400).json({ error: msg });
    }
  });

  const handleUpdateUserPassword: express.RequestHandler = async (req, res) => {
    try {
      const userId = String(req.params.id || "");
      const { newPassword } = req.body || {};
      await persistence.updateUserPassword(userId, String(newPassword || ""));
      res.json({ ok: true });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Erro ao atualizar senha.";
      res.status(400).json({ error: msg });
    }
  };

  app.post("/api/admin/users/:id/password", requireAdmin, handleUpdateUserPassword);
  app.patch("/api/admin/users/:id/password", requireAdmin, handleUpdateUserPassword);

  app.delete("/api/admin/users/:id", requireAdmin, async (req, res) => {
    try {
      const user = (req as express.Request & { user?: PublicUserRecord }).user!;
      const userId = String(req.params.id || "");
      await persistence.deleteTeamUser(userId, user.id);
      res.json({ ok: true });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Erro ao remover usuário.";
      res.status(400).json({ error: msg });
    }
  });

  /**
   * Admin Gemini API Configuration Routes (Protected by requireAdmin)
   */
  app.get("/api/admin/gemini-config", requireAdmin, async (_req, res) => {
    try {
      res.json(await persistence.getPublicGeminiConfigStatus());
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "Erro ao consultar configuração Gemini.",
      });
    }
  });

  app.put("/api/admin/gemini-config", requireAdmin, async (req, res) => {
    try {
      const rawKey = String(req.body?.apiKey || "");
      const status = await persistence.setGeminiApiKey(rawKey);
      res.json(status);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro ao salvar a chave da API Gemini.";
      res.status(400).json({ error: msg });
    }
  });

  app.delete("/api/admin/gemini-config", requireAdmin, async (_req, res) => {
    try {
      const status = await persistence.clearGeminiApiKey();
      res.json(status);
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "Erro ao remover chave da API Gemini.",
      });
    }
  });

  app.post("/api/admin/gemini-config/test", requireAdmin, async (req, res) => {
    const typedKey = String(req.body?.apiKey || "").trim();
    const effective = await persistence.getEffectiveGeminiApiKey();
    const keyToTest = typedKey || effective.apiKey;

    if (!keyToTest) {
      res.status(400).json({
        error:
          "Nenhuma chave Gemini informada ou configurada para testar.",
      });
      return;
    }
    if (/\s/.test(keyToTest) || keyToTest.length < 10) {
      res.status(400).json({
        error:
          "Formato de chave inválido (mínimo de 10 caracteres sem espaços).",
      });
      return;
    }

    try {
      const ai = getAiClient(keyToTest);
      await Promise.race([
        ai.models.list({ config: { pageSize: 1 } }),
        new Promise((_, reject) =>
          setTimeout(
            () =>
              reject(
                new Error("Tempo limite excedido ao conectar à API Gemini.")
              ),
            15000
          )
        ),
      ]);
      res.json({
        ok: true,
        message: "Conexão com a API Gemini validada com sucesso.",
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Falha ao validar a chave na API Gemini.";
      res.status(400).json({ error: msg });
    }
  });

  /**
   * Shared Saved Analyses Library Routes (Protected by requireAuth + Firestore/SQLite persistence)
   */
  app.get("/api/saved-analyses", requireAuth, async (req, res) => {
    try {
      const user = (req as express.Request & { user?: PublicUserRecord }).user!;
      const analyses = await persistence.listAnalysisSummariesForUser(user);
      res.json({
        analyses,
        storageBackend: persistence.getStorageStatus().backend,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : "Erro ao listar análises salvas.",
      });
    }
  });

  app.get("/api/saved-analyses/:id", requireAuth, async (req, res) => {
    try {
      const user = (req as express.Request & { user?: PublicUserRecord }).user!;
      const id = String(req.params.id || "");
      const outcome = await persistence.getAnalysisById(id, user);
      if (outcome.status === "not_found") {
        res.status(404).json({ error: "Análise não encontrada." });
        return;
      }
      if (outcome.status === "forbidden") {
        res.status(403).json({
          error:
            "Esta análise é privada e pertence a outro usuário da equipe.",
        });
        return;
      }
      res.json({ analysis: outcome.analysis });
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error ? err.message : "Erro ao carregar análise.",
      });
    }
  });

  app.post("/api/saved-analyses", requireAuth, async (req, res) => {
    try {
      const user = (req as express.Request & { user?: PublicUserRecord }).user!;
      const body = req.body || {};
      if (!Array.isArray(body.clusters) || body.clusters.length === 0) {
        res.status(400).json({
          error:
            "Execute a análise com os agentes antes de salvar na Biblioteca (nenhum termo gerado).",
        });
        return;
      }
      const uniqueId = `analysis_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      const record = await persistence.createAnalysis(
        { ...body, id: uniqueId },
        user
      );
      res.status(201).json({ analysis: record });
    } catch (err: unknown) {
      if (err instanceof ForbiddenError) {
        res.status(403).json({ error: err.message });
        return;
      }
      const msg =
        err instanceof Error ? err.message : "Erro ao salvar análise.";
      res.status(400).json({ error: msg });
    }
  });

  app.put("/api/saved-analyses/:id", requireAuth, async (req, res) => {
    try {
      const user = (req as express.Request & { user?: PublicUserRecord }).user!;
      const id = String(req.params.id || "");
      const body = req.body || {};
      if (!Array.isArray(body.clusters) || body.clusters.length === 0) {
        res.status(400).json({
          error:
            "Não é possível atualizar a análise sem termos na nuvem de palavras.",
        });
        return;
      }
      const updated = await persistence.updateAnalysis(id, body, user);
      if (!updated) {
        res.status(404).json({ error: "Análise não encontrada." });
        return;
      }
      res.json({ analysis: updated });
    } catch (err: unknown) {
      if (err instanceof ForbiddenError) {
        res.status(403).json({ error: err.message });
        return;
      }
      const msg =
        err instanceof Error ? err.message : "Erro ao atualizar análise.";
      res.status(400).json({ error: msg });
    }
  });

  app.delete("/api/saved-analyses/:id", requireAuth, async (req, res) => {
    try {
      const user = (req as express.Request & { user?: PublicUserRecord }).user!;
      const id = String(req.params.id || "");
      const outcome = await persistence.deleteAnalysis(id, user);
      if (outcome === "not_found") {
        res.status(404).json({ error: "Análise não encontrada." });
        return;
      }
      if (outcome === "forbidden") {
        res.status(403).json({
          error: "Apenas o autor ou um administrador pode remover esta análise.",
        });
        return;
      }
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error ? err.message : "Erro ao remover análise.",
      });
    }
  });

  /**
   * POST /api/analyze-corpus
   * Protected by server-side authentication.
   */
  app.post("/api/analyze-corpus", async (req, res) => {
    const authUser = await getAuthenticatedUser(req);
    if (!authUser) {
      res.status(401).json({
        error: "Não autenticado. Faça login para executar a análise.",
      });
      return;
    }

    req.setTimeout(0);
    res.setTimeout(0);
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
    res.status(200);
    res.flushHeaders();

    const sendEvent = (eventObj: Record<string, unknown>) => {
      try {
        res.write(JSON.stringify(eventObj) + "\n");
      } catch {
        // Ignore if client closed stream
      }
    };

    const keepAliveTimer = setInterval(() => {
      sendEvent({ type: "heartbeat", timestamp: Date.now() });
    }, 3500);

    const finishStream = () => {
      clearInterval(keepAliveTimer);
      res.end();
    };

    try {
      const {
        rawCorpusText,
        rawCsvContent,
        csvFileName,
        preAggregatedClusters,
        systemPrompt,
        surveyQuestion,
        executionMode = "antigravity-sandbox",
        customStopwords = [],
        maxTerms = 26,
      } = req.body;

      const { apiKey } = await persistence.getEffectiveGeminiApiKey();
      if (!apiKey) {
        sendEvent({
          type: "error",
          error:
            "Chave GEMINI_API_KEY não configurada no servidor. Configure em Módulo Admin → Configuração da API Gemini ou defina GEMINI_API_KEY.",
        });
        finishStream();
        return;
      }

      const STAGE1_TIMEOUT_MS = 180000; // 3 minutes per parallel Stage 1 agent
      const STAGE2_SANDBOX_TIMEOUT_MS = 120000; // 2 minutes for Antigravity Stage 2 classifier
      const STAGE2_FALLBACK_TIMEOUT_MS = 90000; // 90s for fast structured classifier fallback
      const targetMaxClusters = Math.min(60, Math.max(10, Number(maxTerms) || 28));

      const compactFrequencies = (preAggregatedClusters || [])
        .slice(0, 90)
        .map(
          (c: {
            canonical: string;
            totalCount: number;
            synonyms: { word: string; count: number }[];
          }) =>
            `${c.canonical} (${c.totalCount}) [${(c.synonyms || [])
              .slice(0, 6)
              .map((s) => `${s.word}:${s.count}`)
              .join(", ")}]`
        )
        .join("\n");

      const effectiveSystemPrompt =
        (systemPrompt || "").trim() ||
        "Você é um analista sênior de pesquisa qualitativa e inteligência editorial. Leia a pergunta geradora (extraída do cabeçalho do CSV) para compreender o contexto da pesquisa, remova conectores e ecos do enunciado, aglutine sinônimos e classifique os conceitos exclusivamente em eixos temáticos emergentes das respostas reais (sem temas ou categorias pré-fixadas).";

      const hasOriginalCsv =
        typeof rawCsvContent === "string" && rawCsvContent.trim().length > 0;

      const parsedUploaded = hasOriginalCsv
        ? parseSurveyCsvOrText(rawCsvContent, csvFileName || "pesquisa.csv")
        : null;

      const responses: SurveyResponseRow[] = parsedUploaded
        ? parsedUploaded.structuredResponses
        : splitPastedResponses(String(rawCorpusText || ""));

      const exactTotalRespondents = responses.length;

      const effectiveQuestion =
        (surveyQuestion || "").trim() ||
        parsedUploaded?.detectedQuestion ||
        "Questão aberta da pesquisa.";

      // Escape RFC 4180 keeping internal paragraphs intact inside quotes so csv.DictReader sees 1 row = 1 respondent
      const escapeRfc4180Cell = (val: string) =>
        `"${String(val || "").replace(/"/g, '""')}"`;

      const mountedCsvContent = [
        `"id_respondente",${escapeRfc4180Cell(effectiveQuestion)}`,
        ...responses.map(
          (r) => `${escapeRfc4180Cell(r.id)},${escapeRfc4180Cell(r.text)}`
        ),
      ].join("\n");

      const formattedWithIds = responses
        .map((r) => `[ID ${r.id}] ${r.text}`)
        .join("\n\n");

      const rawInputLength = mountedCsvContent.length;
      const truncatedForQualitative = rawInputLength > 500000;

      const fullCorpusPayload = `RESPOSTAS ABERTAS DOS ${exactTotalRespondents} PARTICIPANTES (CADA BLOCO [ID X] = 1 RESPONDENTE):\n"""\n${formattedWithIds.slice(0, 500000)}\n"""`;

      const buildBalancedCorpusSample = (maxChars = 45000): string => {
        const source = formattedWithIds;
        if (source.length <= maxChars) return source;
        const partLen = Math.floor(maxChars / 3);
        const midStart = Math.max(0, Math.floor((source.length - partLen) / 2));
        return [
          source.slice(0, partLen),
          "\n...[amostra intermediária]...\n",
          source.slice(midStart, midStart + partLen),
          "\n...[amostra final]...\n",
          source.slice(source.length - partLen),
        ].join("");
      };

      const ai = getAiClient(apiKey);
      const SANDBOX_CSV_PATH = "data/pesquisa.csv";

      const extractJsonFromOutput = (
        fullOutput: string,
        codeCalls: { code: string; output: string; rawOutput: string }[]
      ): Record<string, unknown> | null => {
        const candidates: string[] = [];
        if (fullOutput && fullOutput.trim()) {
          const fenced = fullOutput.match(/```json\s*([\s\S]*?)\s*```/i);
          if (fenced?.[1]) candidates.push(fenced[1]);
          const braceMatch = fullOutput.match(/(\{[\s\S]*\})/);
          if (braceMatch?.[1]) candidates.push(braceMatch[1]);
          candidates.push(fullOutput);
        }
        // Also inspect Python stdout from code_execution calls (latest first)
        for (let i = codeCalls.length - 1; i >= 0; i--) {
          const out = codeCalls[i].rawOutput?.trim();
          if (out && out.includes('"clusters"')) {
            const braceMatch = out.match(/(\{[\s\S]*\})/);
            if (braceMatch?.[1]) candidates.push(braceMatch[1]);
          }
        }
        for (const cand of candidates) {
          try {
            const parsed =
              parseAndRepairGeminiJson<Record<string, unknown>>(cand);
            if (
              parsed &&
              Array.isArray(parsed.clusters) &&
              parsed.clusters.length > 0
            ) {
              return parsed;
            }
          } catch {
            // Try next candidate
          }
        }
        return null;
      };

      const parseQualitativeSections = (rawText: string) => {
        const cleaned = rawText.trim();
        const execMatch = cleaned.match(
          /\[\[SINTESE_EXECUTIVA\]\]([\s\S]*?)(?=\[\[RELATORIO_ANALITICO\]\]|\[\[TAXONOMIA_EMERGENTE\]\]|$)/i
        );
        const reportMatch = cleaned.match(
          /\[\[RELATORIO_ANALITICO\]\]([\s\S]*?)(?=\[\[TAXONOMIA_EMERGENTE\]\]|$)/i
        );
        const taxonomyMatch = cleaned.match(
          /\[\[TAXONOMIA_EMERGENTE\]\]([\s\S]*)$/i
        );

        if (reportMatch?.[1]?.trim()) {
          const report = reportMatch[1].trim();
          const exec =
            execMatch?.[1]?.trim() ||
            report
              .split(/\n\n+/)
              .map((p) => p.trim())
              .filter(Boolean)[0]
              ?.slice(0, 380) ||
            "Síntese qualitativa concluída com sucesso.";
          return {
            executiveSummary: exec,
            analyticalReport: report,
            emergentTaxonomy: taxonomyMatch?.[1]?.trim() || "",
          };
        }

        const paragraphs = cleaned
          .replace(/\[\[SINTESE_EXECUTIVA\]\]/gi, "")
          .replace(/\[\[RELATORIO_ANALITICO\]\]/gi, "")
          .replace(/\[\[TAXONOMIA_EMERGENTE\]\]/gi, "")
          .split(/\n\n+/)
          .map((p) => p.trim())
          .filter(Boolean);

        return {
          executiveSummary:
            paragraphs[0]?.slice(0, 380) ||
            "Síntese qualitativa concluída com sucesso.",
          analyticalReport:
            paragraphs.join("\n\n") ||
            "Relatório analítico concluído a partir da leitura integral das respostas.",
          emergentTaxonomy: taxonomyMatch?.[1]?.trim() || "",
        };
      };

      const classifierResponseFormat = {
        type: Type.OBJECT,
        properties: {
          executiveSummary: {
            type: Type.STRING,
            description:
              "Síntese executiva curta (2 frases) respondendo à pergunta da pesquisa.",
          },
          totalRespondents: {
            type: Type.INTEGER,
            description:
              "Número total de respostas/respondentes únicos analisados no corpus.",
          },
          removedConnectorsSample: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              "Exemplos de conectores ou palavras da pergunta descartadas.",
          },
          clusters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                canonical: {
                  type: Type.STRING,
                  description:
                    "Conceito canônico claro em português (1 a 3 palavras) que represente os sinônimos aglutinados.",
                },
                totalCount: {
                  type: Type.INTEGER,
                  description:
                    "Soma total das ocorrências de todos os sinônimos aglutinados neste conceito.",
                },
                respondentCount: {
                  type: Type.INTEGER,
                  description:
                    "Quantidade de respostas/respondentes únicos que mencionaram ao menos um termo deste conceito.",
                },
                respondentPct: {
                  type: Type.NUMBER,
                  description:
                    "Percentual de respondentes únicos (0 a 100, com 1 casa decimal) que mencionaram este conceito.",
                },
                strategicScore: {
                  type: Type.INTEGER,
                  description: "Relevância estratégica (1 a 100).",
                },
                category: {
                  type: Type.STRING,
                  description:
                    "Categoria ou eixo temático emergente descoberto diretamente dos dados desta pesquisa (não use categorias fixas).",
                },
                strategicExplanation: {
                  type: Type.STRING,
                  description:
                    "Explicação analítica fluida (2 a 3 frases em texto corrido) baseada exclusivamente no que os respondentes disseram ao usar este conceito.",
                },
                synonyms: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      word: { type: Type.STRING },
                      count: { type: Type.INTEGER },
                    },
                    required: ["word", "count"],
                  },
                },
                contexts: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    "2 a 3 trechos literais curtos extraídos das respostas reais que mencionam este conceito.",
                },
                nuances: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    "2 a 4 nuances qualitativas específicas observadas nas falas sobre este conceito.",
                },
                subthemes: {
                  type: Type.ARRAY,
                  description:
                    "2 a 4 subtemas internos reais identificados dentro das respostas sobre este conceito.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      weightLabel: { type: Type.STRING },
                      description: { type: Type.STRING },
                    },
                    required: ["label", "weightLabel", "description"],
                  },
                },
                associatedThemes: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    "2 a 4 temas ou conceitos adjacentes que aparecem junto com este nas respostas.",
                },
              },
              required: [
                "canonical",
                "totalCount",
                "respondentCount",
                "respondentPct",
                "strategicScore",
                "category",
                "strategicExplanation",
                "synonyms",
                "contexts",
                "nuances",
                "subthemes",
                "associatedThemes",
              ],
            },
          },
        },
        required: [
          "executiveSummary",
          "totalRespondents",
          "removedConnectorsSample",
          "clusters",
        ],
      };

      const useAntigravitySandbox = executionMode === "antigravity-sandbox";

      sendEvent({
        type: "trace",
        trace: {
          phase: "stage1-agents",
          stepType: "status",
          title: useAntigravitySandbox
            ? "Etapa 1 — Iniciando 2 Agentes Antigravity em Paralelo"
            : "Etapa 1 — Iniciando 2 Agentes em Paralelo (Interactions API)",
          detail: useAntigravitySandbox
            ? `Agente 1 (Quantitativo Python · gemini-4-neon) e Agente 2 (Qualitativo · gemini-4-carbon) analisando "${csvFileName || "pesquisa.csv"}" frente à pergunta "${effectiveQuestion.slice(0, 90)}..."`
            : `Agente 1 (Code Execution · gemini-4-neon) e Agente 2 (High Thinking · gemini-4-carbon) analisando 100% das respostas.`,
        },
      });

      if (truncatedForQualitative && !useAntigravitySandbox) {
        sendEvent({
          type: "trace",
          trace: {
            phase: "stage1-agents",
            stepType: "warning",
            title: "Corpus extenso (> 500 mil caracteres)",
            detail: `O material enviado tem ${rawInputLength.toLocaleString("pt-BR")} caracteres e foi limitado aos primeiros 500.000 caracteres no modo direto.`,
          },
        });
      }

      // =========================================================================
      // ETAPA 1 · AGENTE 1 (QUANTITATIVO): Lê 100% do CSV em Python, calcula
      // respondentes únicos, n-gramas, frequências e coocorrências sem viés
      // =========================================================================
      const runQuantitativeDirect = async (): Promise<{
        auditSummary: string;
        interactionId: string | null;
        usedSandbox: boolean;
      }> => {
        const directQuantPrompt = `PERGUNTA GERADORA DA PESQUISA (CONTEXTO DO CABEÇALHO):
"${effectiveQuestion}"

${fullCorpusPayload}

PALAVRAS BLOQUEADAS PELO ANALISTA:
${(customStopwords || []).join(", ") || "Nenhuma"}

${compactFrequencies ? `CONTAGEM AUXILIAR DE REFERÊNCIA:\n${compactFrequencies}\n` : ""}

TAREFA DA ETAPA 1 (AGENTE QUANTITATIVO):
Use Python (code_execution) para ler 100% das respostas (ignorando o cabeçalho/pergunta na 1ª linha), remover conectores, stopwords, palavras bloqueadas e ecos literais da própria pergunta.
Calcule em Python e imprima um resumo estruturado contendo:
1. Total de respostas/respondentes únicos ("total_respondents").
2. Os 50 unigramas e 30 bigramas/n-gramas mais frequentes com contagem de menções E contagem de respondentes únicos.
3. Os principais pares de coocorrência reais entre termos dentro da mesma resposta.`;

        const interaction = await ai.interactions.create(
          {
            model: "gemini-4-neon",
            system_instruction: effectiveSystemPrompt,
            tools: [{ type: "code_execution" }],
            generation_config: {
              thinking_level: "medium",
            },
            input: directQuantPrompt,
          },
          { timeout: STAGE1_TIMEOUT_MS }
        );

        const extracted = extractStepText(
          interaction.steps as InteractionStepLike[]
        );
        for (const c of extracted.codeCalls.slice(0, 3)) {
          sendEvent({
            type: "trace",
            trace: {
              phase: "agent-quantitative",
              stepType: "code_execution",
              title: "Agente 1 (Code Execution): Auditoria Python",
              detail: `${c.code.slice(0, 300)}\n→ Saída: ${c.output.slice(0, 260)}`,
            },
          });
        }

        const auditSummary = (
          extracted.fullOutput ||
          interaction.output_text ||
          extracted.codeCalls.map((c) => c.rawOutput).join("\n")
        ).trim();

        sendEvent({
          type: "trace",
          trace: {
            phase: "agent-quantitative",
            stepType: "status",
            title: "Agente 1 Concluído: Auditoria Quantitativa Pronta",
            detail: auditSummary.slice(0, 320),
          },
        });

        return {
          auditSummary,
          interactionId: interaction.id || null,
          usedSandbox: false,
        };
      };

      const runQuantitativeAgent = async (): Promise<{
        auditSummary: string;
        interactionId: string | null;
        usedSandbox: boolean;
      }> => {
        if (useAntigravitySandbox) {
          sendEvent({
            type: "trace",
            trace: {
              phase: "agent-quantitative",
              stepType: "status",
              title: `Agente 1 (Antigravity · Python): Auditando ${csvFileName || "pesquisa.csv"}`,
              detail: `Lendo "${SANDBOX_CSV_PATH}" em sessão Antigravity (1ª linha = pergunta, 2ª+ = respostas).`,
            },
          });

          const quantSandboxPrompt = `ARQUIVO CSV PADRONIZADO NO WORKSPACE:
Caminho: ${SANDBOX_CSV_PATH}
- TOTAL EXATO DE RESPONDENTES NO ARQUIVO: ${exactTotalRespondents}
- COLUNAS (RFC 4180): "id_respondente" (ID único de cada respondente) e a coluna da pergunta "${effectiveQuestion}".
- IMPORTANTE: Uma mesma resposta pode conter múltiplos parágrafos dentro das aspas; SEMPRE use csv.DictReader e conte por "id_respondente" único.

PALAVRAS BLOQUEADAS PELO ANALISTA:
${(customStopwords || []).join(", ") || "Nenhuma"}

SUA MISSÃO NA ETAPA 1 (AGENTE QUANTITATIVO):
1. Use Python (csv.DictReader) para ler 100% dos ${exactTotalRespondents} registros de "${SANDBOX_CSV_PATH}", identificando cada respondente pelo campo "id_respondente".
2. Remova conectores em português, palavras bloqueadas e palavras que apenas repetem o enunciado da pergunta "${effectiveQuestion}".
3. Calcule e salve um arquivo "data/quant_audit.json" no workspace (e também imprima um resumo claro na resposta) contendo:
   - "survey_question": pergunta detectada no cabeçalho
   - "total_respondents": ${exactTotalRespondents}
   - "top_terms": os 60 termos/radicais e bigramas mais frequentes com {"term", "mentions", "respondents", "pct", "variants", "sample_quotes"} (contando respondentes únicos via set de id_respondente e incluindo até 2 trechos literais curtos em "sample_quotes")
   - "cooccurrences": principais termos que aparecem juntos dentro do mesmo id_respondente
4. NÃO invente categorias ainda — um Agente Classificador na Etapa 2 combinará sua auditoria numérica com a análise qualitativa do Agente 2 nesta mesma sessão.`;

          try {
            const agentInteraction = await ai.interactions.create(
              {
                agent: "antigravity-preview-09-2026",
                environment: {
                  type: "remote",
                  sources: [
                    {
                      type: "inline",
                      content: mountedCsvContent,
                      target: SANDBOX_CSV_PATH,
                    },
                  ],
                },
                system_instruction: effectiveSystemPrompt,
                agent_config: {
                  type: "antigravity",
                  model: "gemini-4-neon",
                },
                input: quantSandboxPrompt,
              },
              { timeout: STAGE1_TIMEOUT_MS }
            );

            const extracted = extractStepText(
              agentInteraction.steps as InteractionStepLike[]
            );

            for (const t of extracted.thoughts.slice(0, 2)) {
              sendEvent({
                type: "trace",
                trace: {
                  phase: "agent-quantitative",
                  stepType: "thought",
                  title: "Agente 1 (Antigravity): Planejamento Quantitativo",
                  detail: t.slice(0, 400),
                },
              });
            }

            for (const c of extracted.codeCalls.slice(0, 3)) {
              sendEvent({
                type: "trace",
                trace: {
                  phase: "agent-quantitative",
                  stepType: "code_execution",
                  title: "Agente 1 (Antigravity): Execução Python no Sandbox",
                  detail: `${c.code.slice(0, 300)}\n→ Saída: ${c.output.slice(0, 260)}`,
                },
              });
            }

            const auditSummary = (
              extracted.fullOutput ||
              agentInteraction.output_text ||
              extracted.codeCalls.map((c) => c.rawOutput).join("\n")
            ).trim();

            if (auditSummary && agentInteraction.id) {
              sendEvent({
                type: "trace",
                trace: {
                  phase: "agent-quantitative",
                  stepType: "status",
                  title: "Agente 1 Concluído (Sessão Antigravity Pronta)",
                  detail: auditSummary.slice(0, 320),
                },
              });
              return {
                auditSummary,
                interactionId: agentInteraction.id,
                usedSandbox: true,
              };
            }
          } catch (sandboxErr: unknown) {
            const sbMsg =
              sandboxErr instanceof Error
                ? sandboxErr.message
                : String(sandboxErr);
            console.warn(
              "Aviso no Agente 1 Antigravity, alternando para Code Execution direto:",
              sbMsg
            );
            sendEvent({
              type: "trace",
              trace: {
                phase: "agent-quantitative",
                stepType: "status",
                title: "Agente 1: Alternando para Python Code Execution direto",
                detail: sbMsg.slice(0, 220),
              },
            });
          }
        }

        return runQuantitativeDirect();
      };

      // =========================================================================
      // ETAPA 1 · AGENTE 2 (QUALITATIVO): Lê integralmente a pergunta e as
      // respostas, sem exemplos temáticos pré-fixados, descobrindo a taxonomia
      // orgânica da pesquisa
      // =========================================================================
      const runQualitativeDirect = async (): Promise<{
        executiveSummary: string;
        analyticalReport: string;
        emergentTaxonomy: string;
        step1Reflection: string;
        interactionId: string | null;
      }> => {
        const qualitativePrompt = `PERGUNTA GERADORA DA PESQUISA (EXTRAÍDA DO CABEÇALHO DO CSV):
"${effectiveQuestion}"

${fullCorpusPayload}

PALAVRAS BLOQUEADAS PELO ANALISTA:
${(customStopwords || []).join(", ") || "Nenhuma"}

SUA MISSÃO COMO AGENTE QUALITATIVO SÊNIOR (ETAPA 1):
Analise integralmente as respostas acima à luz do System Prompt e da Pergunta Geradora.
IMPORTANTE: NÃO presuma nem force nenhum tema externo que não esteja nas respostas desta pesquisa. Deixe os temas, tensões e categorias emergirem 100% do material lido.
Use EXATAMENTE estes três marcadores:

[[SINTESE_EXECUTIVA]]
Escreva exatamente 2 frases diretas sintetizando o que os participantes responderam à pergunta.

[[RELATORIO_ANALITICO]]
Escreva um memorando analítico fluido de 4 a 5 parágrafos bem articulados (separados por linha em branco) cobrindo:
1. O padrão central das respostas diante da pergunta feita.
2. As nuances internas, motivos e contradições observadas nas falas reais (apenas dos temas presentes neste corpus).
3. As vozes minoritárias, demandas emergentes e alertas relevantes que não aparecem só na contagem bruta.
4. Um fechamento claro com recomendações práticas aderentes ao contexto definido no System Prompt.

[[TAXONOMIA_EMERGENTE]]
Liste de 4 a 7 eixos temáticos orgânicos que emergiram exclusivamente destas respostas (nome do eixo + o que ele reúne neste conjunto específico de respostas), para orientar a classificação final dos termos na Etapa 2.`;

        let qualInteraction;
        try {
          qualInteraction = await ai.interactions.create(
            {
              model: "gemini-4-carbon",
              system_instruction: effectiveSystemPrompt,
              generation_config: {
                thinking_level: "high",
              },
              input: qualitativePrompt,
            },
            { timeout: STAGE1_TIMEOUT_MS }
          );
        } catch (carbonErr: unknown) {
          console.warn(
            "Aviso no Agente Qualitativo (gemini-4-carbon), usando gemini-4-neon com high thinking:",
            carbonErr instanceof Error ? carbonErr.message : String(carbonErr)
          );
          qualInteraction = await ai.interactions.create(
            {
              model: "gemini-4-neon",
              system_instruction: effectiveSystemPrompt,
              generation_config: {
                thinking_level: "high",
              },
              input: qualitativePrompt,
            },
            { timeout: STAGE1_TIMEOUT_MS }
          );
        }

        const qualExtracted = extractStepText(
          qualInteraction.steps as InteractionStepLike[]
        );

        for (const t of qualExtracted.thoughts.slice(0, 2)) {
          sendEvent({
            type: "trace",
            trace: {
              phase: "agent-qualitative",
              stepType: "thought",
              title: "Agente 2 (Qualitativo · High Thinking): Reflexão",
              detail: t.slice(0, 400),
            },
          });
        }

        const rawProse = (
          qualExtracted.fullOutput ||
          qualInteraction.output_text ||
          ""
        ).trim();
        const { executiveSummary, analyticalReport, emergentTaxonomy } =
          parseQualitativeSections(rawProse);

        sendEvent({
          type: "trace",
          trace: {
            phase: "agent-qualitative",
            stepType: "reflection_output",
            title: "Agente 2 Concluído: Leitura Qualitativa & Taxonomia Emergente",
            detail: analyticalReport.slice(0, 480),
          },
        });

        return {
          executiveSummary,
          analyticalReport,
          emergentTaxonomy,
          step1Reflection:
            qualExtracted.thoughts.join("\n\n").slice(0, 4000) ||
            analyticalReport,
          interactionId: qualInteraction.id || null,
        };
      };

      const runQualitativeAgent = async (): Promise<{
        executiveSummary: string;
        analyticalReport: string;
        emergentTaxonomy: string;
        step1Reflection: string;
        interactionId: string | null;
      }> => {
        if (useAntigravitySandbox) {
          sendEvent({
            type: "trace",
            trace: {
              phase: "agent-qualitative",
              stepType: "status",
              title: "Agente 2 (Antigravity · Qualitativo): Lendo Respostas Completas",
              detail: `Analisando "${SANDBOX_CSV_PATH}" (gemini-4-carbon) frente à pergunta "${effectiveQuestion.slice(0, 90)}..."`,
            },
          });

          const qualSandboxPrompt = `ARQUIVO CSV PADRONIZADO NO WORKSPACE:
Caminho: ${SANDBOX_CSV_PATH}
- TOTAL EXATO DE RESPONDENTES NO ARQUIVO: ${exactTotalRespondents}
- COLUNAS (RFC 4180): "id_respondente" (ID único de cada respondente) e a coluna da pergunta "${effectiveQuestion}".

PALAVRAS BLOQUEADAS PELO ANALISTA:
${(customStopwords || []).join(", ") || "Nenhuma"}

SUA MISSÃO NA ETAPA 1 (AGENTE QUALITATIVO SÊNIOR):
1. ${
            truncatedForQualitative
              ? `Devido ao grande volume (> 500 mil caracteres), leia blocos estratificados representativos cobrindo início, meio e fim das ${exactTotalRespondents} respostas em "${SANDBOX_CSV_PATH}" (usando csv.DictReader por "id_respondente") à luz do System Prompt e da Pergunta Geradora.`
              : `Leia 100% das ${exactTotalRespondents} respostas em "${SANDBOX_CSV_PATH}" (usando csv.DictReader por "id_respondente") à luz do System Prompt e da Pergunta Geradora.`
          }
2. NÃO presuma nem force nenhum tema externo pré-concebido. Descubra os temas, significados e eixos exclusivamente a partir do que está escrito neste arquivo.
3. Responda usando EXATAMENTE estes três marcadores:

[[SINTESE_EXECUTIVA]]
Escreva exatamente 2 frases diretas sintetizando o que os participantes responderam à pergunta.

[[RELATORIO_ANALITICO]]
Escreva um memorando analítico fluido de 4 a 5 parágrafos bem articulados (separados por linha em branco) cobrindo:
1. O padrão central das respostas diante da pergunta feita.
2. As nuances internas, argumentos e tensões observadas nas falas reais.
3. As vozes secundárias, demandas emergentes e alertas relevantes que não aparecem só na contagem bruta.
4. Um fechamento claro com recomendações práticas aderentes ao objetivo definido no System Prompt.

[[TAXONOMIA_EMERGENTE]]
Liste de 4 a 7 eixos temáticos orgânicos que emergiram exclusivamente destas respostas (nome do eixo + definição curta do que ele engloba neste conjunto específico), para que a Etapa 2 (Classificador) classifique todos os conceitos da nuvem.`;

          try {
            const qualSandboxInteraction = await ai.interactions.create(
              {
                agent: "antigravity-preview-09-2026",
                environment: {
                  type: "remote",
                  sources: [
                    {
                      type: "inline",
                      content: mountedCsvContent,
                      target: SANDBOX_CSV_PATH,
                    },
                  ],
                },
                system_instruction: effectiveSystemPrompt,
                agent_config: {
                  type: "antigravity",
                  model: "gemini-4-carbon",
                },
                input: qualSandboxPrompt,
              },
              { timeout: STAGE1_TIMEOUT_MS }
            );

            const extracted = extractStepText(
              qualSandboxInteraction.steps as InteractionStepLike[]
            );

            for (const t of extracted.thoughts.slice(0, 2)) {
              sendEvent({
                type: "trace",
                trace: {
                  phase: "agent-qualitative",
                  stepType: "thought",
                  title: "Agente 2 (Antigravity): Reflexão Qualitativa",
                  detail: t.slice(0, 400),
                },
              });
            }

            const rawProse = (
              extracted.fullOutput ||
              qualSandboxInteraction.output_text ||
              ""
            ).trim();

            if (rawProse) {
              const { executiveSummary, analyticalReport, emergentTaxonomy } =
                parseQualitativeSections(rawProse);

              sendEvent({
                type: "trace",
                trace: {
                  phase: "agent-qualitative",
                  stepType: "reflection_output",
                  title:
                    "Agente 2 Concluído (Antigravity): Relatório & Taxonomia Emergente",
                  detail: analyticalReport.slice(0, 480),
                },
              });

              return {
                executiveSummary,
                analyticalReport,
                emergentTaxonomy,
                step1Reflection:
                  extracted.thoughts.join("\n\n").slice(0, 4000) ||
                  analyticalReport,
                interactionId: qualSandboxInteraction.id || null,
              };
            }
          } catch (qualSbErr: unknown) {
            const msg =
              qualSbErr instanceof Error
                ? qualSbErr.message
                : String(qualSbErr);
            console.warn(
              "Aviso no Agente 2 Antigravity, alternando para modelo direto (gemini-4-carbon):",
              msg
            );
            sendEvent({
              type: "trace",
              trace: {
                phase: "agent-qualitative",
                stepType: "status",
                title: "Agente 2: Alternando para Gemini 4 Carbon direto",
                detail: msg.slice(0, 220),
              },
            });
          }
        }

        return runQualitativeDirect();
      };

      // =========================================================================
      // EXECUÇÃO PARALELA DA ETAPA 1 (AGENTE 1 QUANTITATIVO + AGENTE 2 QUALITATIVO)
      // =========================================================================
      const [quantResult, qualResult] = await Promise.all([
        runQuantitativeAgent(),
        runQualitativeAgent(),
      ]);

      // =========================================================================
      // ETAPA 2 · CLASSIFICADOR NA MESMA SESSÃO ANTIGRAVITY
      // Combina a auditoria Python (data/pesquisa.csv + data/quant_audit.json)
      // com o relatório e a taxonomia emergente do Agente 2 para classificar
      // sinônimos, categorias emergentes, subtemas, nuances e citações reais.
      // =========================================================================
      sendEvent({
        type: "trace",
        trace: {
          phase: "stage2-classifier",
          stepType: "status",
          title:
            quantResult.usedSandbox && quantResult.interactionId
              ? "Etapa 2 — Classificador na Mesma Sessão Antigravity"
              : "Etapa 2 — Classificador & Estruturador Final",
          detail:
            "Cruzando a auditoria quantitativa com a taxonomia emergente do Agente 2 para classificar conceitos, subtemas, nuances e citações literais.",
        },
      });

      const buildClassifierPrompt = (includeRawCorpus: boolean) => `ETAPA 2 — CLASSIFICAÇÃO E ESTRUTURAÇÃO FINAL DA WORD CLOUD

PERGUNTA GERADORA DA PESQUISA:
"${effectiveQuestion}"

TOTAL EXATO DE RESPONDENTES: ${exactTotalRespondents} (coluna "id_respondente" em ${SANDBOX_CSV_PATH}).

PALAVRAS BLOQUEADAS PELO ANALISTA:
${(customStopwords || []).join(", ") || "Nenhuma"}

SÍNTESE & TAXONOMIA EMERGENTE PRODUZIDA PELO AGENTE 2 (QUALITATIVO):
---
Síntese Executiva:
${qualResult.executiveSummary}

Taxonomia Emergente Descoberta nas Respostas:
${qualResult.emergentTaxonomy || "(Use os eixos temáticos presentes no Relatório Analítico abaixo.)"}

Relatório Analítico:
${qualResult.analyticalReport}
---

AUDITORIA QUANTITATIVA DO AGENTE 1:
${quantResult.auditSummary.slice(0, 16000)}

${includeRawCorpus ? `\nCORPUS BALANCEADO PARA VERIFICAÇÃO DE CITAÇÕES:\n${buildBalancedCorpusSample(45000)}\n` : ""}

SUA MISSÃO COMO CLASSIFICADOR (USE PYTHON SOBRE "${SANDBOX_CSV_PATH}" SE ESTIVER NO SANDBOX):
1. Selecione até ${targetMaxClusters} conceitos canônicos (1 a 3 palavras cada) que representem fielmente o que os participantes responderam à pergunta "${effectiveQuestion}". Descarte conectores e palavras que apenas repetem o enunciado da pergunta.
2. Classifique cada conceito em uma "category" escolhida exclusivamente dentre os eixos da Taxonomia Emergente acima (NUNCA invente categorias fixas de outros temas).
3. Para cada conceito, verifique via Python em "${SANDBOX_CSV_PATH}" (ou na auditoria acima):
   - "totalCount": soma exata das ocorrências de todos os sinônimos aglutinados
   - "respondentCount": quantidade exata de respostas/linhas únicas que mencionam o conceito ou algum de seus sinônimos
   - "respondentPct": round(respondentCount / totalRespondents * 100, 1)
   - "synonyms": até 8 variantes reais encontradas com suas contagens
   - "contexts": 2 a 3 trechos literais curtos extraídos diretamente das respostas reais
   - "strategicExplanation": explicação analítica fluida (2 a 3 frases) específica para ESTE conceito e baseada no que os participantes realmente disseram
   - "subthemes": 2 a 4 subtemas internos reais observados nas respostas deste conceito (com label, weightLabel com contagem/percentual real, e description)
   - "nuances": 2 a 4 nuances qualitativas reais observadas nas falas sobre este conceito
   - "associatedThemes": 2 a 4 outros conceitos/temas citados junto a este nas respostas
4. Imprima JSON 100% válido via json.dumps(..., ensure_ascii=False) dentro de um bloco \`\`\`json seguindo EXATAMENTE esta estrutura:
{
  "executiveSummary": "Síntese executiva curta (2 frases).",
  "totalRespondents": 120,
  "removedConnectorsSample": ["termo1", "termo2"],
  "clusters": [
    {
      "canonical": "Conceito Canônico",
      "totalCount": 18,
      "respondentCount": 14,
      "respondentPct": 11.7,
      "strategicScore": 95,
      "category": "Eixo Temático Emergente",
      "strategicExplanation": "Explicação específica baseada nas respostas reais.",
      "synonyms": [{ "word": "variante1", "count": 11 }, { "word": "variante2", "count": 7 }],
      "contexts": ["Trecho literal 1 das respostas.", "Trecho literal 2 das respostas."],
      "nuances": ["Nuance real 1 observada nas respostas.", "Nuance real 2."],
      "subthemes": [
        { "label": "Subtema Real 1", "weightLabel": "6 de 14 respostas (42.9%)", "description": "Descrição fiel ao conteúdo das respostas." }
      ],
      "associatedThemes": ["Tema Adjacente 1", "Tema Adjacente 2"]
    }
  ]
}`;

      let classifierParsed: Record<string, unknown> | null = null;
      let finalSessionId: string | null = quantResult.interactionId;
      let finalUsedSandbox = false;

      if (quantResult.usedSandbox && quantResult.interactionId) {
        try {
          const stage2Interaction = await ai.interactions.create(
            {
              agent: "antigravity-preview-09-2026",
              previous_interaction_id: quantResult.interactionId,
              environment: "remote",
              system_instruction: effectiveSystemPrompt,
              agent_config: {
                type: "antigravity",
                model: "gemini-4-neon",
              },
              input: buildClassifierPrompt(false),
            },
            { timeout: STAGE2_SANDBOX_TIMEOUT_MS }
          );

          const stage2Extracted = extractStepText(
            stage2Interaction.steps as InteractionStepLike[]
          );

          for (const c of stage2Extracted.codeCalls.slice(0, 3)) {
            sendEvent({
              type: "trace",
              trace: {
                phase: "stage2-classifier",
                stepType: "code_execution",
                title: "Etapa 2 (Antigravity): Classificação Python na Sessão",
                detail: `${c.code.slice(0, 300)}\n→ Saída: ${c.output.slice(0, 260)}`,
              },
            });
          }

          const rawStage2Out =
            stage2Extracted.fullOutput || stage2Interaction.output_text || "";
          const parsedStage2 = extractJsonFromOutput(
            rawStage2Out,
            stage2Extracted.codeCalls
          );

          if (parsedStage2) {
            classifierParsed = parsedStage2;
            finalSessionId = stage2Interaction.id || quantResult.interactionId;
            finalUsedSandbox = true;
            sendEvent({
              type: "trace",
              trace: {
                phase: "stage2-classifier",
                stepType: "status",
                title:
                  "Etapa 2 Concluída (Sessão Antigravity): Classificação & JSON Auditados",
                detail: `${Array.isArray(parsedStage2.clusters) ? parsedStage2.clusters.length : 0} conceitos classificados em eixos emergentes.`,
              },
            });
          } else {
            sendEvent({
              type: "trace",
              trace: {
                phase: "stage2-classifier",
                stepType: "status",
                title: "Etapa 2: Alternando para Classificador Estruturado Rápido",
                detail:
                  "A saída da sessão Antigravity não continha JSON de clusters válido. Consolidando com formato JSON estruturado.",
              },
            });
          }
        } catch (stage2Err: unknown) {
          const stage2Msg =
            stage2Err instanceof Error ? stage2Err.message : String(stage2Err);
          console.warn(
            "Aviso no Classificador Etapa 2 (Antigravity), consolidando via JSON estruturado:",
            stage2Msg
          );
          sendEvent({
            type: "trace",
            trace: {
              phase: "stage2-classifier",
              stepType: "status",
              title: "Etapa 2: Alternando para Classificador Estruturado Rápido",
              detail: stage2Msg.slice(0, 220),
            },
          });
        }
      }

      if (!classifierParsed) {
        sendEvent({
          type: "trace",
          trace: {
            phase: "stage2-classifier",
            stepType: "status",
            title: "Etapa 2 — Estruturando JSON e Citações Finais (Classificador)",
            detail:
              "Consolidando auditoria quantitativa + taxonomia emergente em formato JSON estruturado...",
          },
        });

        const fallbackClassifierInteraction = await ai.interactions.create(
          {
            model: "gemini-4-neon",
            system_instruction: effectiveSystemPrompt,
            generation_config: {
              thinking_level: "low",
            },
            input: buildClassifierPrompt(true),
            response_format: classifierResponseFormat,
          },
          { timeout: STAGE2_FALLBACK_TIMEOUT_MS }
        );

        const fbExtracted = extractStepText(
          fallbackClassifierInteraction.steps as InteractionStepLike[]
        );
        const rawFbJson = (
          fbExtracted.fullOutput ||
          fallbackClassifierInteraction.output_text ||
          ""
        ).trim();
        classifierParsed =
          parseAndRepairGeminiJson<Record<string, unknown>>(rawFbJson);
        finalSessionId =
          fallbackClassifierInteraction.id ||
          quantResult.interactionId ||
          qualResult.interactionId;

        sendEvent({
          type: "trace",
          trace: {
            phase: "stage2-classifier",
            stepType: "status",
            title: "Etapa 2 Concluída: Classificação Estruturada",
            detail: `${Array.isArray(classifierParsed?.clusters) ? classifierParsed.clusters.length : 0} conceitos classificados em eixos emergentes.`,
          },
        });
      }

      const mergedClusters = Array.isArray(classifierParsed?.clusters)
        ? classifierParsed.clusters
        : [];

      const audited = verifyAndAuditClusters(
        mergedClusters as Record<string, unknown>[],
        responses
      );

      if (audited.clusters.length === 0) {
        sendEvent({
          type: "error",
          error:
            "Os agentes concluíram o processamento, mas nenhum conceito classificado pôde ser confirmado nas respostas reais do arquivo.",
        });
        finishStream();
        return;
      }

      const mergedExecutiveSummary =
        qualResult.executiveSummary ||
        (typeof classifierParsed?.executiveSummary === "string"
          ? classifierParsed.executiveSummary
          : "Análise concluída pelos agentes.");

      sendEvent({
        type: "trace",
        trace: {
          phase: "dual-agent-merge",
          stepType: "status",
          title: "Auditoria Determinística Concluída (100% das Respostas)",
          detail: `${audited.clusters.length} conceitos verificados em ${audited.totalRespondents} respondentes únicos (descartados=${audited.droppedHallucinatedClustersCount}, citações substituídas/verificadas=${audited.replacedQuotesCount}).`,
        },
      });

      sendEvent({
        type: "result",
        data: {
          ...classifierParsed,
          clusters: audited.clusters,
          totalRespondents: audited.totalRespondents,
          executiveSummary: mergedExecutiveSummary,
          analyticalReport: qualResult.analyticalReport,
          step1Reflection: qualResult.step1Reflection,
          quantInteractionId: quantResult.interactionId,
          qualInteractionId: qualResult.interactionId,
          sessionInteractionId: finalSessionId,
          lastInteractionId: finalSessionId,
          truncatedForQualitative: truncatedForQualitative,
          sourceMode: finalUsedSandbox
            ? "antigravity-sandbox"
            : "interactions-2step",
        },
      });
      finishStream();
    } catch (error: unknown) {
      const errMessage =
        error instanceof Error
          ? error.message
          : "Erro inesperado ao executar os agentes de análise.";
      console.error("Erro em /api/analyze-corpus:", errMessage);
      sendEvent({
        type: "error",
        error: errMessage,
      });
      finishStream();
    }
  });

  /**
   * POST /api/inspect-cluster-nuances
   * On-demand deep-dive when clicking a specific term in the Word Cloud.
   * Chains in the active Antigravity session (when available) or falls back to
   * structured Gemini 4 Neon reasoning — zero hardcoded topic examples.
   */
  app.post("/api/inspect-cluster-nuances", requireAuth, async (req, res) => {
    try {
      const {
        canonical,
        category,
        synonyms = [],
        matchingResponses = [],
        surveyQuestion,
        systemPrompt,
        customFocusQuestion,
        previousInteractionId,
        sourceMode,
      } = req.body;

      const { apiKey } = await persistence.getEffectiveGeminiApiKey();
      if (!apiKey) {
        res.status(500).json({
          error:
            "Chave GEMINI_API_KEY não configurada no servidor. Configure em Módulo Admin → Configuração da API Gemini ou defina GEMINI_API_KEY.",
        });
        return;
      }

      const effectiveSystemPrompt =
        (systemPrompt || "").trim() ||
        "Você é um analista sênior de pesquisa qualitativa. Analise estritamente o que os respondentes disseram à luz da pergunta geradora e do contexto fornecido.";

      const synonymListStr = (synonyms as { word: string; count: number }[])
        .map((s) => `${s.word} (${s.count}x)`)
        .join(", ");

      const promptInput = `APROFUNDAMENTO ESTRATÉGICO DE CONCEITO DA WORD CLOUD:
Conceito Selecionado pelo Analista: "${canonical}" (Eixo: ${category})
Sinônimos e Variações Aglutinados neste Conceito: ${synonymListStr}
Pergunta Geradora da Pesquisa: "${surveyQuestion || "Questão aberta da pesquisa"}"
${
  customFocusQuestion
    ? `PERGUNTA ESPECÍFICA DO ANALISTA SOBRE ESTE TERMO: "${customFocusQuestion}"`
    : ""
}

TRECHOS DAS RESPOSTAS QUE MENCIONAM ESTE CONCEITO E SEUS SINÔNIMOS:
"""
${(matchingResponses as string[]).join("\n---\n").slice(0, 120000)}
"""

TAREFA:
Analise profundamente apenas as evidências reais presentes nas respostas (e no arquivo data/pesquisa.csv da sessão, se estiver no sandbox) para o conceito "${canonical}" e devolva JSON válido com:
1. "deepDiveSummary": síntese analítica aprofundada explicando o que os respondentes realmente disseram ao acionar este conceito (e resposta direta à pergunta específica do analista, se houver).
2. "nuances": 3 a 5 nuances qualitativas exatas observadas nas falas (sem inventar ou extrapolar temas ausentes).
3. "subthemes": 2 a 4 subtemas internos reais que compõem as menções a este conceito (com "label", "weightLabel" e "description").
4. "associatedThemes": 2 a 4 temas ou conceitos adjacentes citados junto a este nas respostas.`;

      const prevId =
        typeof previousInteractionId === "string" &&
        previousInteractionId.trim().length > 0
          ? previousInteractionId.trim()
          : undefined;

      const ai = getAiClient(apiKey);
      const deepDiveResponseFormat = {
        type: Type.OBJECT,
        properties: {
          deepDiveSummary: {
            type: Type.STRING,
            description:
              "Síntese analítica aprofundada sobre o que os respondentes realmente dizem ao acionar este conceito (e resposta à pergunta específica do analista, se houver).",
          },
          nuances: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              "3 a 5 nuances qualitativas detalhadas encontradas nas respostas para este conceito.",
          },
          subthemes: {
            type: Type.ARRAY,
            description:
              "2 a 4 subtemas internos reais que compõem as menções a este conceito.",
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                weightLabel: {
                  type: Type.STRING,
                  description:
                    "Peso relativo ou frequência real observada nos trechos.",
                },
                description: { type: Type.STRING },
              },
              required: ["label", "weightLabel", "description"],
            },
          },
          associatedThemes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              "Temas adjacentes frequentemente citados junto a este conceito.",
          },
        },
        required: [
          "deepDiveSummary",
          "nuances",
          "subthemes",
          "associatedThemes",
        ],
      };

      if (sourceMode === "antigravity-sandbox" && prevId) {
        try {
          const antigravityDeepDive = await ai.interactions.create(
            {
              agent: "antigravity-preview-09-2026",
              previous_interaction_id: prevId,
              environment: "remote",
              system_instruction: effectiveSystemPrompt,
              agent_config: {
                type: "antigravity",
                model: "gemini-4-neon",
              },
              input: `${promptInput}\n\nUse Python em "data/pesquisa.csv" se precisar conferir todos os trechos literais e devolva APENAS um bloco \`\`\`json com as chaves: "deepDiveSummary", "nuances", "subthemes", "associatedThemes".`,
            },
            { timeout: 180000 }
          );

          const extractedAg = extractStepText(
            antigravityDeepDive.steps as InteractionStepLike[]
          );
          const rawAg = (
            extractedAg.fullOutput ||
            antigravityDeepDive.output_text ||
            ""
          ).trim();
          const cleanedFence = rawAg.match(/```json\s*([\s\S]*?)\s*```/i)?.[1] || rawAg;
          const parsedAg =
            parseAndRepairGeminiJson<Record<string, unknown>>(cleanedFence);

          if (parsedAg && typeof parsedAg.deepDiveSummary === "string") {
            res.json({
              ...parsedAg,
              interactionId: antigravityDeepDive.id || prevId,
            });
            return;
          }
        } catch (agDeepErr: unknown) {
          console.warn(
            "Aviso no deep-dive Antigravity, alternando para gemini-4-neon direto:",
            agDeepErr instanceof Error ? agDeepErr.message : String(agDeepErr)
          );
        }
      }

      let interaction;
      try {
        interaction = await ai.interactions.create(
          {
            model: "gemini-4-neon",
            ...(prevId && sourceMode !== "antigravity-sandbox"
              ? { previous_interaction_id: prevId }
              : {}),
            system_instruction: effectiveSystemPrompt,
            generation_config: {
              thinking_level: "medium",
            },
            input: promptInput,
            response_format: deepDiveResponseFormat,
          },
          { timeout: 180000 }
        );
      } catch (chainErr: unknown) {
        if (!prevId) {
          throw chainErr;
        }
        console.warn(
          "Aviso ao encadear previous_interaction_id no deep-dive, executando sem histórico:",
          chainErr instanceof Error ? chainErr.message : String(chainErr)
        );
        interaction = await ai.interactions.create(
          {
            model: "gemini-4-neon",
            system_instruction: effectiveSystemPrompt,
            generation_config: {
              thinking_level: "medium",
            },
            input: promptInput,
            response_format: deepDiveResponseFormat,
          },
          { timeout: 180000 }
        );
      }

      const extracted = extractStepText(
        interaction.steps as InteractionStepLike[]
      );
      const rawJsonStr = (
        extracted.fullOutput ||
        interaction.output_text ||
        ""
      ).trim();

      const parsed = parseAndRepairGeminiJson<Record<string, unknown>>(
        rawJsonStr
      );

      res.json({
        ...parsed,
        interactionId: interaction.id,
      });
    } catch (error: unknown) {
      const errMessage =
        error instanceof Error
          ? error.message
          : "Erro ao aprofundar nuances do conceito.";
      console.error("Erro em /api/inspect-cluster-nuances:", errMessage);
      res.status(500).json({ error: errMessage });
    }
  });

  const distPath = path.join(__dirname, "dist");
  const hasBuiltDist = fs.existsSync(path.join(distPath, "index.html"));
  const isDevelopment = process.env.NODE_ENV === "development";

  if (isDevelopment || !hasBuiltDist) {
    process.env.DISABLE_HMR = "true";
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor LéxicoNuvem rodando em http://localhost:${PORT}`);
  });
}

startServer();
