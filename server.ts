import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import { parseAndRepairGeminiJson } from "./src/utils/jsonRepair.ts";
import {
  AuthManager,
  ForbiddenError,
  type PublicUserRecord,
  resolveDefaultDbPath,
  SavedAnalysesStore,
  SlidingWindowRateLimiter,
} from "./src/utils/authStore.ts";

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

function getAiClient() {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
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
  const authManager = new AuthManager(resolveDefaultDbPath());
  const savedAnalysesStore = new SavedAnalysesStore(authManager.getDatabase());
  const authRateLimiter = new SlidingWindowRateLimiter(10, 15 * 60 * 1000);

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "15mb" }));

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
  const getAuthenticatedUser = (
    req: express.Request
  ): PublicUserRecord | null => {
    const authHeader = req.headers.authorization;
    const fromHeader = authManager.verifySessionToken(authHeader);
    if (fromHeader) return fromHeader;

    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    return authManager.verifyRawSessionToken(cookieToken);
  };

  const requireAuth: express.RequestHandler = (req, res, next) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({
        error: "Sessão expirada ou não autenticada. Faça login para continuar.",
      });
      return;
    }
    (req as express.Request & { user?: PublicUserRecord }).user = user;
    next();
  };

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({
        error: "Sessão expirada ou não autenticada. Faça login para continuar.",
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
  };

  /**
   * Authentication & Initial Admin Bootstrap Routes
   */
  app.get("/api/auth/status", (_req, res) => {
    res.json(authManager.getAuthStatus());
  });

  app.post("/api/auth/setup-admin", (req, res) => {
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
      const result = authManager.claimInitialAdmin({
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

  app.post("/api/auth/login", (req, res) => {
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
      const result = authManager.login({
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

  app.post("/api/auth/logout", (req, res) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    authManager.logout(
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
  app.get("/api/admin/users", requireAdmin, (_req, res) => {
    res.json({
      users: authManager.listUsers(),
      securityStatus: {
        robotsTxtBlocked: true,
        xRobotsTagNoIndex: true,
        metaRobotsNoIndex: true,
        hasEnvAdminConfigured: authManager.hasEnvAdmin(),
      },
    });
  });

  app.post("/api/admin/users", requireAdmin, (req, res) => {
    try {
      const { email, name, password, role } = req.body || {};
      const created = authManager.createTeamUser({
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

  const handleUpdateUserPassword: express.RequestHandler = (req, res) => {
    try {
      const userId = String(req.params.id || "");
      const { newPassword } = req.body || {};
      authManager.updateUserPassword(userId, String(newPassword || ""));
      res.json({ ok: true });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Erro ao atualizar senha.";
      res.status(400).json({ error: msg });
    }
  };

  app.post("/api/admin/users/:id/password", requireAdmin, handleUpdateUserPassword);
  app.patch("/api/admin/users/:id/password", requireAdmin, handleUpdateUserPassword);

  app.delete("/api/admin/users/:id", requireAdmin, (req, res) => {
    try {
      const user = (req as express.Request & { user?: PublicUserRecord }).user!;
      const userId = String(req.params.id || "");
      authManager.deleteTeamUser(userId, user.id);
      res.json({ ok: true });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Erro ao remover usuário.";
      res.status(400).json({ error: msg });
    }
  });

  /**
   * Shared Saved Analyses Library Routes (Protected by requireAuth + SQLite persistence)
   */
  app.get("/api/saved-analyses", requireAuth, (req, res) => {
    const user = (req as express.Request & { user?: PublicUserRecord }).user!;
    const list = savedAnalysesStore.listAnalysesForUser(user);
    res.json({ analyses: list });
  });

  app.post("/api/saved-analyses", requireAuth, (req, res) => {
    try {
      const user = (req as express.Request & { user?: PublicUserRecord }).user!;
      const record = savedAnalysesStore.upsertAnalysis(req.body || {}, user);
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

  app.delete("/api/saved-analyses/:id", requireAuth, (req, res) => {
    const user = (req as express.Request & { user?: PublicUserRecord }).user!;
    const id = String(req.params.id || "");
    const outcome = savedAnalysesStore.deleteAnalysis(id, user);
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
  });

  /**
   * POST /api/analyze-corpus
   * Protected by server-side authentication.
   */
  app.post("/api/analyze-corpus", async (req, res) => {
    const authUser = getAuthenticatedUser(req);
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

      if (!process.env.GEMINI_API_KEY) {
        sendEvent({
          type: "error",
          error:
            "Chave GEMINI_API_KEY não configurada no servidor. Verifique Settings > Secrets.",
        });
        finishStream();
        return;
      }

      const HIGH_TIMEOUT_MS = 300000; // 5 minutes per specialist agent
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
        "Você é um analista sênior de pesquisa qualitativa e inteligência editorial do Intercept Brasil. Analise as respostas abertas dos leitores, remova conectores e palavras que apenas repetem a pergunta, e aglutine sinônimos e variações sob conceitos estratégicos claros.";

      const hasOriginalCsv =
        typeof rawCsvContent === "string" && rawCsvContent.trim().length > 0;

      const csvFirstLineHeader = hasOriginalCsv
        ? rawCsvContent
            .replace(/^\uFEFF/, "")
            .split(/\r?\n/)
            .map((l: string) => l.trim())
            .find((l: string) => l.length > 0)
            ?.replace(/^["']|["']$/g, "")
            .trim()
        : undefined;

      const effectiveQuestion =
        (surveyQuestion || "").trim() ||
        csvFirstLineHeader ||
        "Questão aberta geral da pesquisa com leitores do Intercept Brasil.";

      const escapeCsvCell = (val: string) =>
        `"${val.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
      const responseLines = String(rawCorpusText || "")
        .split(/\n+/)
        .map((l) => l.trim())
        .filter((l) => l.length > 1);

      const mountedCsvContent = hasOriginalCsv
        ? rawCsvContent.trim()
        : [
            `"id_resposta",${escapeCsvCell(effectiveQuestion)}`,
            ...responseLines.map(
              (line, idx) => `"${idx + 1}",${escapeCsvCell(line)}`
            ),
          ].join("\n");

      const rawInputLength = hasOriginalCsv
        ? rawCsvContent.length
        : (rawCorpusText || "").length;
      const truncatedForQualitative = rawInputLength > 500000;

      const fullCorpusPayload = hasOriginalCsv
        ? `ARQUIVO CSV ORIGINAL (${csvFileName || "pesquisa.csv"} — 1ª linha é a pergunta geradora, 2ª linha em diante são as respostas):\n"""\n${rawCsvContent.slice(0, 500000)}\n"""`
        : `RESPOSTAS ABERTAS DOS LEITORES:\n"""\n${(rawCorpusText || "").slice(0, 500000)}\n"""`;

      const ai = getAiClient();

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
          /\[\[SINTESE_EXECUTIVA\]\]([\s\S]*?)(?=\[\[RELATORIO_ANALITICO\]\]|$)/i
        );
        const reportMatch = cleaned.match(
          /\[\[RELATORIO_ANALITICO\]\]([\s\S]*)$/i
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
          };
        }

        const paragraphs = cleaned
          .replace(/\[\[SINTESE_EXECUTIVA\]\]/gi, "")
          .replace(/\[\[RELATORIO_ANALITICO\]\]/gi, "")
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
        };
      };

      const quantResponseFormat = {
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
                    "Conceito canônico estratégico em português (2 a 3 palavras no máx).",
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
                  description: "Eixo temático editorial do conceito.",
                },
                strategicExplanation: {
                  type: Type.STRING,
                  description:
                    "Explicação analítica fluida (2 a 3 frases em texto corrido) explicando o que este termo reúne e quais nuances os leitores expressaram nele.",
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

      sendEvent({
        type: "trace",
        trace: {
          phase: "dual-agent-dispatch",
          stepType: "status",
          title:
            "Iniciando 2 Agentes Especialistas em Paralelo (Timeout: 5 min)",
          detail: `Agente 1 (Quantitativo/JSON via Python ${executionMode === "antigravity-sandbox" ? "Sandbox" : "Code Execution"}) + Agente 2 (Qualitativo Sênior com High Thinking em prosa livre) disparados simultaneamente sobre 100% dos dados.`,
        },
      });

      if (truncatedForQualitative) {
        sendEvent({
          type: "trace",
          trace: {
            phase: "dual-agent-dispatch",
            stepType: "warning",
            title: "Corpus extenso (> 500 mil caracteres)",
            detail: `O material enviado tem ${rawInputLength.toLocaleString("pt-BR")} caracteres. O Agente Qualitativo recebeu os primeiros 500.000 caracteres para manter a janela de contexto; o Agente Sandbox lê o arquivo montado completo.`,
          },
        });
      }

      // =========================================================================
      // AGENTE 2 (QUALITATIVO SÊNIOR): gemini-4-carbon com thinking_level: "high"
      // Prosa editorial livre (SEM response_format JSON) — máxima reflexão sem travar!
      // =========================================================================
      const runQualitativeAgent = async (): Promise<{
        executiveSummary: string;
        analyticalReport: string;
        step1Reflection: string;
        interactionId: string | null;
      }> => {
        sendEvent({
          type: "trace",
          trace: {
            phase: "agent-qualitative",
            stepType: "status",
            title:
              "Agente 2 (Qualitativo · High Thinking): Leitura Profunda e Relatório",
            detail: `Analisando 100% das respostas frente à pergunta "${effectiveQuestion.slice(0, 110)}..." com capacidade máxima de reflexão.`,
          },
        });

        const qualitativePrompt = `PERGUNTA GERADORA DA PESQUISA COM LEITORES:
"${effectiveQuestion}"

${fullCorpusPayload}

PRÉ-CONTAGEM DE APOIO (FREQUÊNCIAS DE REFERÊNCIA):
${compactFrequencies}

PALAVRAS BLOQUEADAS PELO ANALISTA:
${(customStopwords || []).join(", ") || "Nenhuma"}

SUA MISSÃO COMO AGENTE QUALITATIVO SÊNIOR:
Leia integralmente as respostas acima e produza uma análise estratégica profunda e fluida para a equipe editorial do Intercept Brasil.
NÃO devolva JSON, nem listas fragmentadas de sub-termos soltos. Escreva prosa editorial rica e bem articulada usando EXATAMENTE estes dois marcadores:

[[SINTESE_EXECUTIVA]]
Escreva exatamente 2 frases diretas e estratégicas sintetizando o que os leitores responderam à pergunta.

[[RELATORIO_ANALITICO]]
Escreva um memorando analítico fluido de 4 a 5 parágrafos bem articulados (separados por linha em branco) cobrindo:
1. O padrão central das respostas e o que mais mobiliza a audiência diante da pergunta feita.
2. As nuances internas e contradições dentro dos grandes temas (ex.: como menções a meio ambiente articulam povos indígenas, agronegócio, garimpo e crise climática; como segurança pública e crime organizado se conectam a milícias, letalidade policial e estado; ou como política, transparência e democracia aparecem nas falas).
3. As vozes secundárias, demandas emergentes e alertas que não aparecem só na contagem bruta de palavras.
4. Um fechamento claro com recomendações e prioridades estratégicas para a cobertura e tomada de decisão do Intercept Brasil.`;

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
            { timeout: HIGH_TIMEOUT_MS }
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
            { timeout: HIGH_TIMEOUT_MS }
          );
        }

        const qualExtracted = extractStepText(
          qualInteraction.steps as InteractionStepLike[]
        );

        for (const t of qualExtracted.thoughts.slice(0, 3)) {
          sendEvent({
            type: "trace",
            trace: {
              phase: "agent-qualitative",
              stepType: "thought",
              title: "Reflexão Interna (Agente Qualitativo · High Thinking)",
              detail: t.slice(0, 500),
            },
          });
        }

        const rawProse = (
          qualExtracted.fullOutput ||
          qualInteraction.output_text ||
          ""
        ).trim();
        const { executiveSummary, analyticalReport } =
          parseQualitativeSections(rawProse);

        sendEvent({
          type: "trace",
          trace: {
            phase: "agent-qualitative",
            stepType: "reflection_output",
            title: "Agente 2 Concluído: Relatório Qualitativo (High Thinking)",
            detail: analyticalReport.slice(0, 600),
          },
        });

        return {
          executiveSummary,
          analyticalReport,
          step1Reflection:
            qualExtracted.thoughts.join("\n\n").slice(0, 4000) ||
            analyticalReport,
          interactionId: qualInteraction.id || null,
        };
      };

      // =========================================================================
      // AGENTE 1 (QUANTITATIVO & JSON VIA PYTHON): Sandbox Antigravity ou Code Execution
      // Lê 100% do CSV em Python, conta termos, aglutina sinônimos e emite JSON via json.dumps()
      // =========================================================================
      const runQuantitativeCodeExecution = async (): Promise<{
        parsed: Record<string, unknown>;
        interactionId: string | null;
        usedSandbox: boolean;
      }> => {
        sendEvent({
          type: "trace",
          trace: {
            phase: "agent-quantitative",
            stepType: "status",
            title:
              "Agente 1 (Quantitativo · Python Code Execution): Contando e Estruturando JSON",
            detail: `Processando 100% das respostas em Python para contar frequências, aglutinar sinônimos (até ${targetMaxClusters} conceitos) e serializar JSON válido via json.dumps().`,
          },
        });

        const quantCodeExecPrompt = `PERGUNTA GERADORA DA PESQUISA:
"${effectiveQuestion}"

${fullCorpusPayload}

PRÉ-CONTAGEM DE APOIO:
${compactFrequencies}

PALAVRAS BLOQUEADAS ADICIONAIS:
${(customStopwords || []).join(", ") || "Nenhuma"}

TAREFA DO AGENTE QUANTITATIVO (USE CODE EXECUTION EM PYTHON):
1. Use Python (code_execution) para processar 100% das respostas (ignorando a 1ª linha se for cabeçalho/pergunta), remover conectores, stopwords e ecos da pergunta, e auditar as frequências reais dos termos, além do total de respondentes/respostas únicas ("totalRespondents").
2. Aglutine sinônimos contextuais, gírias e flexões sob no máximo ${targetMaxClusters} conceitos estratégicos canônicos em português (máximo 2 a 3 palavras por conceito), somando as contagens exatas de menções em "totalCount", contando quantas respostas distintas citam ao menos um termo do conceito em "respondentCount", calculando "respondentPct = round(respondentCount / totalRespondents * 100, 1)" e listando os sinônimos em "synonyms" (até 8 variantes por conceito).
3. Para cada conceito, escreva em "strategicExplanation" um parágrafo analítico FLUIDO (2 a 3 frases em texto corrido) explicando o que os leitores quiseram dizer ao acionar aquele termo e suas principais nuances.
4. No Python, monte o dicionário final e imprima JSON 100% válido usando json.dumps(resultado, ensure_ascii=False), e devolva esse JSON dentro de um bloco \`\`\`json com EXATAMENTE esta estrutura:
{
  "executiveSummary": "Síntese quantitativa curta (2 frases).",
  "totalRespondents": 120,
  "removedConnectorsSample": ["termo1", "termo2"],
  "clusters": [
    {
      "canonical": "Conceito Estratégico",
      "totalCount": 18,
      "respondentCount": 14,
      "respondentPct": 11.7,
      "strategicScore": 95,
      "category": "Eixo Temático",
      "strategicExplanation": "Explicação fluida de 2 a 3 frases sobre o conceito e suas nuances.",
      "synonyms": [{ "word": "variante1", "count": 11 }, { "word": "variante2", "count": 7 }]
    }
  ]
}`;

        try {
          const codeExecInteraction = await ai.interactions.create(
            {
              model: "gemini-4-neon",
              system_instruction: effectiveSystemPrompt,
              tools: [{ type: "code_execution" }],
              generation_config: {
                thinking_level: "medium",
              },
              input: quantCodeExecPrompt,
            },
            { timeout: HIGH_TIMEOUT_MS }
          );

          const extracted = extractStepText(
            codeExecInteraction.steps as InteractionStepLike[]
          );

          for (const c of extracted.codeCalls) {
            sendEvent({
              type: "trace",
              trace: {
                phase: "agent-quantitative",
                stepType: "code_execution",
                title: "Agente 1: Execução Python (Contagem & json.dumps)",
                detail: `${c.code.slice(0, 350)}\n→ Saída: ${c.output.slice(0, 250)}`,
              },
            });
          }

          const rawOut =
            extracted.fullOutput || codeExecInteraction.output_text || "";
          const parsed = extractJsonFromOutput(rawOut, extracted.codeCalls);
          if (parsed) {
            sendEvent({
              type: "trace",
              trace: {
                phase: "agent-quantitative",
                stepType: "status",
                title:
                  "Agente 1 Concluído: Nuvem de Palavras & JSON Verificados via Python",
                detail: `${Array.isArray(parsed.clusters) ? parsed.clusters.length : 0} conceitos canônicos estruturados com precisão.`,
              },
            });
            return {
              parsed,
              interactionId: codeExecInteraction.id || null,
              usedSandbox: false,
            };
          }
        } catch (codeExecErr: unknown) {
          console.warn(
            "Aviso no Agente 1 (Code Execution), consolidando JSON estruturado via gemini-4-neon:",
            codeExecErr instanceof Error
              ? codeExecErr.message
              : String(codeExecErr)
          );
        }

        // Guaranteed structured fallback (high timeout, no previous_interaction_id overhead)
        const fallbackInteraction = await ai.interactions.create(
          {
            model: "gemini-4-neon",
            system_instruction: effectiveSystemPrompt,
            generation_config: {
              thinking_level: "low",
            },
            input: `PERGUNTA GERADORA: "${effectiveQuestion}"\n\n${fullCorpusPayload}\n\nPRÉ-CONTAGEM:\n${compactFrequencies}\n\nPALAVRAS BLOQUEADAS: ${(customStopwords || []).join(", ") || "Nenhuma"}\n\nGere até ${targetMaxClusters} conceitos canônicos aglutinados para o Word Cloud com somas exatas (totalCount), contagem e percentual de respondentes únicos (totalRespondents, respondentCount, respondentPct), sinônimos (até 8 por conceito) e explicação analítica fluida (2 a 3 frases) por termo.`,
            response_format: quantResponseFormat,
          },
          { timeout: HIGH_TIMEOUT_MS }
        );

        const fbExtracted = extractStepText(
          fallbackInteraction.steps as InteractionStepLike[]
        );
        const rawFbJson = (
          fbExtracted.fullOutput ||
          fallbackInteraction.output_text ||
          ""
        ).trim();
        const parsedFb =
          parseAndRepairGeminiJson<Record<string, unknown>>(rawFbJson);

        sendEvent({
          type: "trace",
          trace: {
            phase: "agent-quantitative",
            stepType: "status",
            title: "Agente 1 Concluído: Nuvem de Palavras Estruturada",
            detail: `${Array.isArray(parsedFb.clusters) ? parsedFb.clusters.length : 0} conceitos estratégicos prontos para fusão.`,
          },
        });

        return {
          parsed: parsedFb,
          interactionId: fallbackInteraction.id || null,
          usedSandbox: false,
        };
      };

      const runQuantitativeAgent = async (): Promise<{
        parsed: Record<string, unknown>;
        interactionId: string | null;
        usedSandbox: boolean;
      }> => {
        if (executionMode === "antigravity-sandbox") {
          sendEvent({
            type: "trace",
            trace: {
              phase: "agent-quantitative",
              stepType: "status",
              title: hasOriginalCsv
                ? `Agente 1 (Sandbox Python): Montando ${csvFileName || "pesquisa.csv"}`
                : "Agente 1 (Sandbox Python): Montando /workspace/data/pesquisa_intercept.csv",
              detail: `Lendo 100% das linhas em Python no Sandbox Linux (1ª linha = pergunta contexto, 2ª+ = respostas) e gerando JSON via json.dumps().`,
            },
          });

          const quantSandboxPrompt = `${effectiveSystemPrompt}

ARQUIVO CSV MONTADO NO SANDBOX LINUX:
O arquivo CSV completo (${csvFileName || "pesquisa_intercept.csv"}) está em:
/workspace/data/pesquisa_intercept.csv
- 1ª LINHA (HEADER): Pergunta geradora da pesquisa: "${effectiveQuestion}"
- 2ª LINHA EM DIANTE: 100% das respostas abertas dos leitores.

PALAVRAS BLOQUEADAS ADICIONAIS:
${(customStopwords || []).join(", ") || "Nenhuma"}

PRÉ-CONTAGEM DE APOIO:
${compactFrequencies}

TAREFA DO AGENTE QUANTITATIVO NO SANDBOX:
1. Utilize Python (code_execution) para abrir e ler 100% das linhas de "/workspace/data/pesquisa_intercept.csv" com csv.reader (usando a 1ª linha como pergunta contexto e da 2ª linha em diante como respostas) e contabilizar "totalRespondents".
2. Descarte conectores, muletas conversacionais e palavras que apenas repetem a pergunta.
3. Aglutine sinônimos contextuais, gírias e flexões sob no máximo ${targetMaxClusters} conceitos estratégicos canônicos em português (máximo 2 a 3 palavras por conceito), somando as menções reais em "totalCount", contando quantas linhas/respondentes distintos citam o conceito em "respondentCount", calculando "respondentPct = round(respondentCount / totalRespondents * 100, 1)" e listando até 8 variantes em "synonyms".
4. Para cada conceito, escreva em "strategicExplanation" um parágrafo analítico FLUIDO (2 a 3 frases em texto corrido natural) explicando o que está contido naquele termo e quais nuances os leitores trouxeram.
5. Gere o JSON final em Python com json.dumps(..., ensure_ascii=False) e devolva-o em um bloco \`\`\`json com EXATAMENTE esta estrutura (o relatório editorial longo está sendo escrito em paralelo por outro agente, foque 100% na precisão dos clusters e JSON):
{
  "executiveSummary": "Síntese quantitativa curta (2 frases) dos termos dominantes no CSV.",
  "totalRespondents": 120,
  "removedConnectorsSample": ["termo1", "termo2"],
  "clusters": [
    {
      "canonical": "Conceito Estratégico",
      "totalCount": 18,
      "respondentCount": 14,
      "respondentPct": 11.7,
      "strategicScore": 95,
      "category": "Eixo Temático",
      "strategicExplanation": "Explicação fluida em 2-3 frases contando o que os leitores expressaram neste termo e suas nuances.",
      "synonyms": [{ "word": "variante1", "count": 11 }, { "word": "variante2", "count": 7 }]
    }
  ]
}`;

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
                      target: "/workspace/data/pesquisa_intercept.csv",
                    },
                  ],
                },
                tools: [{ type: "code_execution" }],
                agent_config: {
                  type: "antigravity",
                  model: "gemini-4-neon",
                },
                input: quantSandboxPrompt,
              },
              { timeout: HIGH_TIMEOUT_MS }
            );

            const extracted = extractStepText(
              agentInteraction.steps as InteractionStepLike[]
            );

            for (const t of extracted.thoughts.slice(0, 3)) {
              sendEvent({
                type: "trace",
                trace: {
                  phase: "agent-quantitative",
                  stepType: "thought",
                  title: "Agente 1 (Sandbox): Raciocínio sobre o CSV",
                  detail: t.slice(0, 500),
                },
              });
            }

            for (const c of extracted.codeCalls) {
              sendEvent({
                type: "trace",
                trace: {
                  phase: "agent-quantitative",
                  stepType: "code_execution",
                  title: "Agente 1: Execução Python no Sandbox Linux",
                  detail: `${c.code.slice(0, 350)}\n→ Saída: ${c.output.slice(0, 250)}`,
                },
              });
            }

            const rawOut =
              extracted.fullOutput || agentInteraction.output_text || "";
            const parsed = extractJsonFromOutput(rawOut, extracted.codeCalls);

            if (parsed) {
              sendEvent({
                type: "trace",
                trace: {
                  phase: "agent-quantitative",
                  stepType: "status",
                  title:
                    "Agente 1 Concluído: CSV Auditado em Python & JSON Estruturado",
                  detail: `${Array.isArray(parsed.clusters) ? parsed.clusters.length : 0} conceitos canônicos validados no Sandbox.`,
                },
              });
              return {
                parsed,
                interactionId: agentInteraction.id || null,
                usedSandbox: true,
              };
            }
          } catch (sandboxErr: unknown) {
            const sbMsg =
              sandboxErr instanceof Error
                ? sandboxErr.message
                : String(sandboxErr);
            console.warn(
              "Aviso no Sandbox Antigravity (Agente 1), prosseguindo com Code Execution direto:",
              sbMsg
            );
            sendEvent({
              type: "trace",
              trace: {
                phase: "agent-quantitative",
                stepType: "status",
                title:
                  "Agente 1: Alternando para Python Code Execution direto",
                detail:
                  "Mantendo o Agente Qualitativo em paralelo enquanto o Agente 1 finaliza a contagem e o JSON...",
              },
            });
          }
        }

        return runQuantitativeCodeExecution();
      };

      // =========================================================================
      // EXECUÇÃO EM PARALELO DOS 2 AGENTES + FUSÃO FINAL
      // =========================================================================
      const [qualResult, quantResult] = await Promise.all([
        runQualitativeAgent(),
        runQuantitativeAgent(),
      ]);

      const mergedClusters = Array.isArray(quantResult.parsed.clusters)
        ? quantResult.parsed.clusters
        : [];
      const mergedExecutiveSummary =
        qualResult.executiveSummary ||
        (typeof quantResult.parsed.executiveSummary === "string"
          ? quantResult.parsed.executiveSummary
          : "Análise concluída pelos dois agentes especialistas.");

      sendEvent({
        type: "trace",
        trace: {
          phase: "dual-agent-merge",
          stepType: "status",
          title: "Fusão Concluída: Quantitativo (Python/JSON) + Qualitativo (High Thinking)",
          detail: `Unificados ${mergedClusters.length} conceitos verificados pelo Agente 1 com o Relatório Analítico profundo produzido pelo Agente 2.`,
        },
      });

      sendEvent({
        type: "result",
        data: {
          ...quantResult.parsed,
          clusters: mergedClusters,
          executiveSummary: mergedExecutiveSummary,
          analyticalReport: qualResult.analyticalReport,
          step1Reflection: qualResult.step1Reflection,
          quantInteractionId: quantResult.interactionId,
          qualInteractionId: qualResult.interactionId,
          lastInteractionId:
            quantResult.interactionId || qualResult.interactionId,
          truncatedForQualitative,
          sourceMode: quantResult.usedSandbox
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
   * Chains from `previousInteractionId` (when available) via `ai.interactions.create`
   * to extract granular nuances, subthemes (e.g., indigenous peoples, agribusiness, militias),
   * and answer custom analyst questions about that specific concept.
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
      } = req.body;

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error:
            "Chave GEMINI_API_KEY não configurada no servidor. Verifique Settings > Secrets.",
        });
        return;
      }

      const effectiveSystemPrompt =
        (systemPrompt || "").trim() ||
        "Você é um analista sênior de inteligência editorial do Intercept Brasil.";

      const synonymListStr = (synonyms as { word: string; count: number }[])
        .map((s) => `${s.word} (${s.count}x)`)
        .join(", ");

      const promptInput = `APROFUNDAMENTO ESTRATÉGICO DE CONCEITO DA WORD CLOUD:
Conceito Selecionado pelo Analista: "${canonical}" (Eixo: ${category})
Sinônimos e Variações Aglutinados neste Conceito: ${synonymListStr}
Pergunta Geradora da Pesquisa: "${surveyQuestion || "Questão aberta da pesquisa Intercept Brasil"}"
${
  customFocusQuestion
    ? `PERGUNTA ESPECÍFICA DO ANALISTA SOBRE ESTE TERMO: "${customFocusQuestion}"`
    : ""
}

RESPOSTAS DOS LEITORES QUE MENCIONAM ESTE CONCEITO E SEUS SINÔNIMOS:
"""
${(matchingResponses as string[]).join("\n---\n").slice(0, 120000)}
"""

TAREFA:
Analise profundamente todas as menções acima ao conceito "${canonical}" e extraia:
1. As nuances qualitativas exatas (quais ângulos, críticas, denúncias ou demandas específicas os leitores trazem dentro deste tema).
2. Os subtemas internos e ramificações (ex: se for Meio Ambiente, quanto se refere a Povos Indígenas, Agronegócio, Garimpo, Eventos Extremos; se for Segurança/Crime Organizado, quanto se refere a Milícias, Letalidade Policial, Sistema Prisional, etc.).
3. Os temas correlacionados e um direcionamento editorial direto (ou resposta direta à pergunta específica do analista).`;

      const prevId =
        typeof previousInteractionId === "string" &&
        previousInteractionId.trim().length > 0
          ? previousInteractionId.trim()
          : undefined;

      const ai = getAiClient();
      const deepDiveResponseFormat = {
        type: Type.OBJECT,
        properties: {
          deepDiveSummary: {
            type: Type.STRING,
            description:
              "Síntese analítica aprofundada sobre o que os leitores realmente dizem ao acionar este conceito (e resposta à pergunta específica do analista, se houver).",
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
              "3 a 4 subtemas internos que compõem as menções a este conceito.",
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                weightLabel: {
                  type: Type.STRING,
                  description:
                    "Peso relativo ou frequência estimada nos trechos.",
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
              "Temas adjacentes frequentemente citados na mesma frase.",
          },
        },
        required: [
          "deepDiveSummary",
          "nuances",
          "subthemes",
          "associatedThemes",
        ],
      };

      let interaction;
      try {
        interaction = await ai.interactions.create(
          {
            model: "gemini-4-neon",
            ...(prevId ? { previous_interaction_id: prevId } : {}),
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
