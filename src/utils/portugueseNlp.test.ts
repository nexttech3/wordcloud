import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  analyzePortugueseCorpus,
  buildGeneralStrategicFindings,
  computeCorpusStats,
  extractContextualNuancesForCluster,
  inferCategory,
  mergeTwoClusters,
  normalizePortugueseStem,
  parseSurveyCsvOrText,
  sentenceMatchesWords,
  AnalysisConfig,
  WordCluster,
} from "./portugueseNlp";
import {
  computeWordCloudLayout,
  CloudDesignConfig,
  getCategoryColor,
  PALETTE_PRESETS,
} from "./cloudLayout";
import { parseAndRepairGeminiJson } from "./jsonRepair";
import { DEFAULT_INTERCEPT_SYSTEM_PROMPT } from "./sampleCorpora";

const defaultConfig: AnalysisConfig = {
  systemPrompt: DEFAULT_INTERCEPT_SYSTEM_PROMPT,
  surveyQuestion:
    "Quais temas ou investigações você considera mais urgentes para o Intercept Brasil priorizar?",
  executionMode: "interactions-2step",
  minWordLength: 3,
  minFrequency: 1,
  maxClusters: 28,
  customStopwords: [],
};

test("remove automaticamente conectores, preposições e muletas conversacionais em português", () => {
  const sample =
    "Eu acho que na minha opinião portanto contudo através de mediante para com sobre o desmatamento e a violência policial.";
  const result = analyzePortugueseCorpus(sample, defaultConfig);

  const canonicals = result.clusters.map((c) => c.canonical.toLowerCase());
  assert.equal(canonicals.includes("portanto"), false);
  assert.equal(canonicals.includes("através"), false);
  assert.equal(canonicals.includes("acho"), false);
  assert.equal(canonicals.includes("opinião"), false);
  assert.ok(result.totalConnectorsRemoved >= 8);
});

test("agrupa flexões morfológicas plural/singular na pré-contagem sem depender de tesauro fixo", () => {
  const sample =
    "As investigações e a investigação revelaram denúncias e uma denúncia grave sobre milícias e milícia.";
  const result = analyzePortugueseCorpus(sample, defaultConfig);

  const investigacao = result.clusters.find((c) =>
    c.canonical.toLowerCase().startsWith("investiga")
  );
  assert.ok(investigacao, "Deve agrupar investigação e investigações");
  assert.equal(investigacao.totalCount, 2);

  const denuncia = result.clusters.find((c) =>
    c.canonical.toLowerCase().startsWith("denúncia")
  );
  assert.ok(denuncia, "Deve agrupar denúncia e denúncias");
  assert.equal(denuncia.totalCount, 2);
});

test("suporta conectores/palavras bloqueadas personalizadas pelo analista", () => {
  const customConfig: AnalysisConfig = {
    ...defaultConfig,
    customStopwords: ["intercept", "brasil"],
  };

  const sample =
    "O Intercept Brasil investiga o desmatamento e o garimpo na Amazônia.";
  const result = analyzePortugueseCorpus(sample, customConfig);

  const hasIntercept = result.clusters.some(
    (c) => c.canonical.toLowerCase() === "intercept"
  );
  assert.equal(hasIntercept, false);
});

test("permite aglutinação manual entre dois clusters preservando contagens", () => {
  const sample = "O desmatamento avança junto com o garimpo ilegal.";
  const result = analyzePortugueseCorpus(sample, defaultConfig);
  assert.ok(result.clusters.length >= 2);

  const first = result.clusters[0];
  const second = result.clusters[1];
  const expectedSum = first.totalCount + second.totalCount;

  const merged = mergeTwoClusters(result.clusters, first.id, second.id);
  const updatedFirst = merged.find((c) => c.id === first.id);
  assert.ok(updatedFirst);
  assert.equal(updatedFirst.totalCount, expectedSum);
  assert.equal(
    merged.some((c) => c.id === second.id),
    false
  );
});

test("normaliza radicais morfológicos e gera layout dentro do viewBox 960x520", () => {
  assert.equal(
    normalizePortugueseStem("investigações"),
    normalizePortugueseStem("investigação")
  );

  const sample =
    "Desmatamento garimpo Amazônia violência policial direitos humanos corrupção orçamento transparência democracia.";
  const result = analyzePortugueseCorpus(sample, defaultConfig);

  const design: CloudDesignConfig = {
    paletteId: "editorial-indigo",
    colorByCategory: true,
    fontPreset: "display-sans",
    layoutGeometry: "archimedean",
    orientation: "horizontal",
    scaling: "sqrt",
    padding: 6,
    showSynonymBadgeCount: true,
    minFontSize: 15,
    maxFontSize: 44,
  };

  const placed = computeWordCloudLayout(result.clusters, design, 960, 520);
  assert.equal(placed.length, result.clusters.length);
  for (const item of placed) {
    assert.ok(Number.isFinite(item.x));
    assert.ok(Number.isFinite(item.y));
    assert.ok(item.x >= 0 && item.x <= 960, `x=${item.x} fora do viewBox`);
    assert.ok(item.y >= 0 && item.y <= 520, `y=${item.y} fora do viewBox`);
    assert.ok(item.fontSize >= 12 && item.fontSize <= 44);
  }
});

test("recupera JSON truncado ou envolvido em markdown da Interactions API", () => {
  const truncated = `   {"executiveSummary":"Resumo executivo.","removedConnectorsSample":["portanto"],"clusters":[{"canonical":"Crise Climática & Amazônia","totalCount":5,"strategicScore":95,"category":"Meio Ambiente & Clima","rationale":"Aglutinado.","synonyms":[{"word":"desmatamento","count":5}]},{"canonical":"Incompleto","totalCount":2`;
  const recovered = parseAndRepairGeminiJson<{
    executiveSummary: string;
    clusters: { canonical: string; totalCount: number }[];
  }>(truncated);

  assert.equal(recovered.executiveSummary, "Resumo executivo.");
  assert.equal(recovered.clusters.length, 1);
  assert.equal(recovered.clusters[0].canonical, "Crise Climática & Amazônia");
});

test("extrai automaticamente a pergunta do cabeçalho CSV e as respostas das linhas seguintes", () => {
  const csvContent = `"Timestamp","Quais temas o Intercept Brasil deve investigar?"
"2026-10-01 10:00","Precisamos de mais reportagens sobre desmatamento e garimpo ilegal na Amazônia."
"2026-10-01 10:05","Investigar violência policial e letalidade nas periferias."`;

  const parsed = parseSurveyCsvOrText(csvContent, "respostas_intercept.csv");
  assert.equal(
    parsed.detectedQuestion,
    "Quais temas o Intercept Brasil deve investigar?"
  );
  assert.equal(parsed.importedRowCount, 2);
  assert.ok(parsed.responsesText.includes("desmatamento"));
  assert.ok(parsed.responsesText.includes("violência policial"));
});

test("mapeia subtemas internos (povos indígenas, agronegócio, milícias) e panorama estratégico por eixo", () => {
  const sample =
    "O desmatamento na Amazônia está ligado ao avanço do agronegócio e invasão de terras indígenas. As milícias e o crime organizado controlam territórios com violência policial.";
  const result = analyzePortugueseCorpus(sample, defaultConfig);

  assert.ok(
    result.strategicFindings.length > 0,
    "Deve gerar o panorama estratégico geral por eixos"
  );

  const amazoniaOrDesmatamento = result.clusters.find((c) =>
    /desmatamento|amaz/i.test(c.canonical)
  );
  assert.ok(amazoniaOrDesmatamento);
  assert.ok(amazoniaOrDesmatamento.subthemes.length > 0);
  assert.ok(amazoniaOrDesmatamento.nuances.length > 0);
  const subthemeLabels = amazoniaOrDesmatamento.subthemes.map((s) => s.label);
  assert.ok(
    subthemeLabels.some((l) => /Indígenas|Agronegócio|Garimpo/i.test(l)),
    "Deve identificar subtemas de Povos Indígenas ou Agronegócio ligados ao termo ambiental"
  );
});

test("gerencia login e senha com scrypt, trava o bootstrap inicial e valida módulo admin", async () => {
  const { AuthManager } = await import("./authStore");
  const manager = new AuthManager(":memory:");

  assert.equal(manager.requiresInitialSetup(), true);

  const claimed = manager.claimInitialAdmin({
    email: "pedro.resende@tibinvestiga.com.br",
    name: "Pedro Resende",
    password: "SenhaForteIntercept2026!",
  });

  assert.equal(claimed.user.role, "admin");
  assert.equal(manager.requiresInitialSetup(), false);

  // Subsequent initial claim must be blocked
  assert.throws(() => {
    manager.claimInitialAdmin({
      email: "outro@tibinvestiga.com.br",
      name: "Outro",
      password: "OutraSenhaForte2026!",
    });
  });

  // Valid login succeeds and issues session token
  const loggedIn = manager.login({
    email: "pedro.resende@tibinvestiga.com.br",
    password: "SenhaForteIntercept2026!",
  });
  const verified = manager.verifySessionToken(`Bearer ${loggedIn.token}`);
  assert.ok(verified);
  assert.equal(verified.email, "pedro.resende@tibinvestiga.com.br");

  // Create team analyst account
  const analyst = manager.createTeamUser({
    email: "analista@tibinvestiga.com.br",
    name: "Analista Intercept",
    password: "AnalistaPassword2026!",
    role: "analyst",
  });
  assert.equal(analyst.role, "analyst");
  assert.equal(manager.listUsers().length, 2);

  // Changing password revokes active sessions for that user
  const analystLogin = manager.login({
    email: "analista@tibinvestiga.com.br",
    password: "AnalistaPassword2026!",
  });
  assert.ok(manager.verifyRawSessionToken(analystLogin.token));
  manager.updateUserPassword(analyst.id, "NovaSenhaForte2026!");
  assert.equal(manager.verifyRawSessionToken(analystLogin.token), null);

  // Revoke analyst account
  manager.deleteTeamUser(analyst.id, claimed.user.id);
  assert.equal(manager.listUsers().length, 1);
  manager.close();
});

test("remove categorias fixas locais e calcula estatísticas factuais e cores dinâmicas", () => {
  assert.equal(inferCategory("Amazônia"), "Sem classificação");
  assert.equal(inferCategory("Violência Policial"), "Sem classificação");
  assert.equal(inferCategory("Orçamento Secreto"), "Sem classificação");

  for (const preset of PALETTE_PRESETS) {
    assert.deepEqual(preset.categoryColors, {});
    const color = getCategoryColor(preset, "Tema Emergente Qualquer");
    assert.ok(preset.colors.includes(color));
  }

  const stats = computeCorpusStats(
    "A transparência no orçamento é urgente.\n\nO orçamento público precisa de transparência.",
    ["orçamento"],
    3
  );
  assert.equal(stats.totalRespondents, 2);
  assert.equal(stats.totalWordsRaw, 9);
  assert.ok(stats.totalConnectorsRemoved >= 4);
  assert.ok(stats.removedConnectorsTop.some((c) => c.word === "orçamento"));
});

test("suporta CSV RFC 4180 com quebras de linha dentro de aspas (multi-coluna e coluna única)", () => {
  const multiColCsv = `"Carimbo","Qual tema deve ser prioridade?"
"2026-10-01","Primeira linha da resposta
continua na segunda linha com ""aspas""."
"2026-10-02","Segunda resposta sobre orçamento secreto."`;

  const parsedMulti = parseSurveyCsvOrText(multiColCsv, "pesquisa_forms.csv");
  assert.equal(parsedMulti.detectedQuestion, "Qual tema deve ser prioridade?");
  assert.equal(parsedMulti.importedRowCount, 2);
  assert.ok(parsedMulti.responsesText.includes("continua na segunda linha"));

  const singleColCsv = `"O que mais preocupa você?"
"Desmatamento e garimpo
na Amazônia."
"Violência policial, milícias e segurança."`;

  const parsedSingle = parseSurveyCsvOrText(singleColCsv, "coluna_unica.csv");
  assert.equal(parsedSingle.detectedQuestion, "O que mais preocupa você?");
  assert.equal(parsedSingle.importedRowCount, 2);
  assert.ok(parsedSingle.responsesText.includes("na Amazônia."));
  assert.ok(parsedSingle.responsesText.includes("milícias e segurança."));
});

test("contabiliza respondentes únicos e percentual separadamente de menções totais", () => {
  const corpus = [
    "Amazônia Amazônia Amazônia desmatamento.",
    "Amazônia precisa de proteção contra garimpo.",
    "Orçamento secreto e corrupção em Brasília.",
  ].join("\n\n");

  const result = analyzePortugueseCorpus(corpus, defaultConfig);
  assert.equal(result.totalRespondents, 3);

  const amazonia = result.clusters.find((c) =>
    c.canonical.toLowerCase().includes("amaz")
  );
  assert.ok(amazonia);
  assert.equal(amazonia.totalCount, 4);
  assert.equal(amazonia.respondentCount, 2);
  assert.equal(amazonia.respondentPct, 66.7);

  const garimpo = result.clusters.find((c) =>
    c.canonical.toLowerCase().includes("garimp")
  );
  assert.ok(garimpo);
  assert.equal(garimpo.totalCount, 1);
  assert.equal(garimpo.respondentCount, 1);
  assert.equal(garimpo.respondentPct, 33.3);
});

test("ordena eixos estratégicos numericamente e não alucina subtemas quando não há frases correspondentes", () => {
  const mkCluster = (
    id: string,
    canonical: string,
    category: string,
    totalCount: number
  ): WordCluster => ({
    id,
    canonical,
    totalCount,
    strategicScore: 80,
    category,
    rationale: "",
    strategicExplanation: "",
    synonyms: [{ word: canonical.toLowerCase(), count: totalCount }],
    contexts: [],
    nuances: [],
    subthemes: [],
    associatedThemes: [],
  });

  const findings = buildGeneralStrategicFindings([
    mkCluster("1", "Orçamento", "Poder, Justiça & Política", 12),
    mkCluster("2", "Amazônia", "Meio Ambiente & Clima", 9),
  ]);
  assert.equal(findings[0].axisTitle, "Poder, Justiça & Política");
  assert.equal(findings[1].axisTitle, "Meio Ambiente & Clima");

  const emptyMatch = extractContextualNuancesForCluster(
    "Transporte",
    "Temas Estratégicos",
    [],
    ["O desmatamento na Amazônia ligado ao agronegócio e garimpo."]
  );
  assert.equal(emptyMatch.associatedThemes.length, 0);
  assert.ok(
    !emptyMatch.subthemes.some((s) => /Agronegócio|Indígenas/i.test(s.label))
  );
});

test("persiste usuários, sessões e análises em SQLite com controle de autoria e rate limiter", async () => {
  const { AuthManager, SavedAnalysesStore, SlidingWindowRateLimiter, ForbiddenError } =
    await import("./authStore");

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lexiconuvem-test-"));
  const dbFile = path.join(tempDir, "test.db");

  try {
    const auth1 = new AuthManager(dbFile);
    const admin = auth1.claimInitialAdmin({
      email: "admin@tibinvestiga.com.br",
      name: "Admin",
      password: "AdminPassword2026!",
    });
    const analyst1 = auth1.createTeamUser({
      email: "a1@tibinvestiga.com.br",
      name: "Analista 1",
      password: "AnalystPassword1!",
      role: "analyst",
    });
    const analyst2 = auth1.createTeamUser({
      email: "a2@tibinvestiga.com.br",
      name: "Analista 2",
      password: "AnalystPassword2!",
      role: "analyst",
    });

    const store1 = new SavedAnalysesStore(auth1.getDatabase());
    store1.upsertAnalysis(
      {
        id: "an_privada",
        title: "Privada A1",
        surveyQuestion: "Pergunta?",
        executiveSummary: "Resumo",
        analyticalReport: "Relatório",
        visibility: "private",
        authorId: "spoofed_id",
        clusters: [],
      },
      analyst1
    );
    store1.upsertAnalysis(
      {
        id: "an_equipe",
        title: "Equipe A1",
        surveyQuestion: "Pergunta?",
        executiveSummary: "Resumo",
        analyticalReport: "Relatório",
        visibility: "team",
        totalRespondents: 42,
        clusters: [],
      },
      analyst1
    );
    auth1.close();

    // Reopen fresh instance pointing to the same SQLite file
    const auth2 = new AuthManager(dbFile);
    assert.equal(auth2.requiresInitialSetup(), false);
    assert.ok(auth2.verifyRawSessionToken(admin.token));
    assert.equal(auth2.listUsers().length, 3);

    const store2 = new SavedAnalysesStore(auth2.getDatabase());
    const visibleToA2 = store2.listAnalysesForUser(analyst2);
    assert.equal(visibleToA2.length, 1);
    assert.equal(visibleToA2[0].id, "an_equipe");
    assert.equal(visibleToA2[0].authorId, analyst1.id);
    assert.equal(visibleToA2[0].totalRespondents, 42);

    assert.throws(
      () =>
        store2.upsertAnalysis(
          { id: "an_equipe", title: "Sequestrada" },
          analyst2
        ),
      ForbiddenError
    );
    assert.equal(store2.deleteAnalysis("an_equipe", analyst2), "forbidden");
    assert.equal(store2.deleteAnalysis("an_equipe", admin.user), "deleted");
    auth2.close();

    const limiter = new SlidingWindowRateLimiter(3, 60_000);
    assert.equal(limiter.consume("ip1", 1000).allowed, true);
    assert.equal(limiter.consume("ip1", 1001).allowed, true);
    assert.equal(limiter.consume("ip1", 1002).allowed, true);
    assert.equal(limiter.consume("ip1", 1003).allowed, false);
    limiter.reset("ip1");
    assert.equal(limiter.consume("ip1", 1004).allowed, true);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("sanitiza payload para o Firestore e formata exportação completa em Markdown e CSV", async () => {
  const {
    sanitizeSavedAnalysisPayload,
    formatAnalysisAsMarkdown,
    formatAnalysisAsCompleteCsv,
  } = await import("./analysisExport");

  const sample =
    "Desmatamento e garimpo ilegal na Amazônia afetam povos indígenas.";
  const result = analyzePortugueseCorpus(sample, defaultConfig);

  const sanitized = sanitizeSavedAnalysisPayload({
    id: "analise_intercept_2026",
    title: "Pesquisa Leitores Intercept 2026",
    surveyQuestion: defaultConfig.surveyQuestion,
    executiveSummary: result.executiveSummary,
    analyticalReport: result.analyticalReport,
    sourceLabel: "pesquisa_leitores.csv",
    totalWordsRaw: result.totalWordsRaw,
    totalConnectorsRemoved: result.totalConnectorsRemoved,
    clusters: result.clusters,
    visibility: "team",
    authorId: "admin_1",
    authorName: "Pedro Resende",
  });

  assert.equal(sanitized.visibility, "team");
  assert.ok(sanitized.clusters.length > 0 && sanitized.clusters.length <= 60);

  const md = formatAnalysisAsMarkdown(sanitized);
  assert.ok(md.includes("# Pesquisa Leitores Intercept 2026"));
  assert.ok(md.includes("## 3. Relatório Analítico Estratégico"));

  const csv = formatAnalysisAsCompleteCsv(sanitized);
  assert.ok(csv.includes("Conceito Canônico"));
  assert.ok(csv.includes("Explicação Estratégica Fluida"));
});

test("gerencia configuração persistente da chave API Gemini no AppSettingsStore", async () => {
  const { AuthManager, AppSettingsStore, maskApiKey } = await import(
    "./authStore"
  );
  assert.equal(maskApiKey("AIzaSy1234567890ABCD"), "AIza••••ABCD");
  assert.equal(maskApiKey("short"), "••••");

  const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "lexiconuvem-gemini-cfg-")
  );
  const dbFile = path.join(tempDir, "settings.db");
  const prevEnvKey = process.env.GEMINI_API_KEY;

  try {
    delete process.env.GEMINI_API_KEY;
    const auth1 = new AuthManager(dbFile);
    const settings1 = new AppSettingsStore(auth1.getDatabase());

    assert.equal(settings1.getPublicGeminiConfigStatus().configured, false);
    assert.equal(settings1.getPublicGeminiConfigStatus().source, "none");

    assert.throws(() => settings1.setGeminiApiKey("curta"));
    assert.throws(() => settings1.setGeminiApiKey("AIza chave com espaco"));

    // Environment fallback works when DB has no key
    process.env.GEMINI_API_KEY = "AIzaEnvFallbackKey123456";
    const envStatus = settings1.getPublicGeminiConfigStatus();
    assert.equal(envStatus.configured, true);
    assert.equal(envStatus.source, "env");
    assert.equal(envStatus.maskedKey, "AIza••••3456");

    // Admin UI key overrides env key and persists across reopen
    const savedStatus = settings1.setGeminiApiKey("AIzaAdminSavedKey987654");
    assert.equal(savedStatus.configured, true);
    assert.equal(savedStatus.source, "admin-ui");
    assert.equal(savedStatus.maskedKey, "AIza••••7654");
    assert.equal(savedStatus.envConfigured, true);
    auth1.close();

    const auth2 = new AuthManager(dbFile);
    const settings2 = new AppSettingsStore(auth2.getDatabase());
    const reloaded = settings2.getEffectiveGeminiApiKey();
    assert.equal(reloaded.apiKey, "AIzaAdminSavedKey987654");
    assert.equal(reloaded.source, "admin-ui");

    // Clearing reverts back to env fallback
    const cleared = settings2.clearGeminiApiKey();
    assert.equal(cleared.source, "env");
    assert.equal(cleared.maskedKey, "AIza••••3456");
    auth2.close();
  } finally {
    if (prevEnvKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = prevEnvKey;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("calcula coocorrências reais sem contaminar termos com povos indígenas ou agronegócio por menção isolada", () => {
  const responses: string[] = [];
  for (let i = 0; i < 20; i++) {
    responses.push(
      "Precisamos investigar a corrupção com emendas parlamentares, desvio de dinheiro público e lobby no congresso."
    );
  }
  responses.push(
    "A corrupção também aparece ligada a terras indígenas e pressão do agronegócio."
  );

  const result = analyzePortugueseCorpus(responses.join("\n\n"), defaultConfig);
  const corrupcao = result.clusters.find((c) =>
    c.canonical.toLowerCase().startsWith("corrup")
  );
  assert.ok(corrupcao);
  assert.equal(corrupcao.totalCount, 21);

  const subLabels = corrupcao.subthemes.map((s) => s.label.toLowerCase());
  assert.ok(
    subLabels.some((l) => /emendas|dinheiro|congresso/.test(l)),
    `Esperava coocorrência real (emendas/dinheiro/congresso), veio: ${subLabels.join(", ")}`
  );
  assert.equal(
    /povos indígenas|agronegócio/i.test(corrupcao.strategicExplanation),
    false,
    "Não deve usar regra fixa de povos indígenas ou agronegócio quando ocorre apenas 1 vez em 21"
  );
});

test("filtra muletas genéricas (etc, grande, temas, questões, relação) e usa matching por palavra inteira", () => {
  const sample =
    "No primeiro momento abordamos grandes temas, questões, relação e etc sobre corrupção e educação.";
  const result = analyzePortugueseCorpus(sample, defaultConfig);
  const canonicals = result.clusters.map((c) => c.canonical.toLowerCase());

  for (const filler of ["etc", "grande", "grandes", "tema", "temas", "questão", "questões", "relação"]) {
    assert.equal(canonicals.includes(filler), false, `Filler '${filler}' não deveria aparecer`);
  }

  assert.equal(sentenceMatchesWords("No primeiro momento tudo mudou.", ["meio"]), false);
  assert.equal(sentenceMatchesWords("Preservar o meio ambiente é urgente.", ["meio"]), true);
});




