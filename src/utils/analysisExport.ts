import { CloudDesignConfig } from "./cloudLayout";
import { WordCluster } from "./portugueseNlp";

export interface SavedAnalysisRecord {
  id: string;
  title: string;
  surveyQuestion: string;
  executiveSummary: string;
  analyticalReport: string;
  sourceLabel: string;
  totalWordsRaw: number;
  totalConnectorsRemoved: number;
  totalRespondents?: number;
  clusters: WordCluster[];
  designConfig?: CloudDesignConfig;
  tags?: string[];
  step1Reflection?: string | null;
  sourceMode?: "interactions-2step" | "antigravity-sandbox";
  visibility: "team" | "private";
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavedAnalysisTopTerm {
  canonical: string;
  totalCount: number;
  respondentCount?: number;
  category: string;
}

export interface SavedAnalysisSummary {
  id: string;
  title: string;
  surveyQuestion: string;
  executiveSummary: string;
  sourceLabel: string;
  totalWordsRaw: number;
  totalConnectorsRemoved: number;
  totalRespondents?: number;
  clusterCount: number;
  topTerms: SavedAnalysisTopTerm[];
  tags: string[];
  visibility: "team" | "private";
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export function sanitizeTags(tags?: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const clean = String(raw || "").trim().slice(0, 32);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 8) break;
  }
  return result;
}

export function toSavedAnalysisSummary(
  record: SavedAnalysisRecord
): SavedAnalysisSummary {
  const clusters = Array.isArray(record.clusters) ? record.clusters : [];
  const sortedTop = [...clusters]
    .sort((a, b) => {
      const scoreB =
        typeof b.respondentCount === "number" ? b.respondentCount : b.totalCount;
      const scoreA =
        typeof a.respondentCount === "number" ? a.respondentCount : a.totalCount;
      return scoreB - scoreA;
    })
    .slice(0, 6)
    .map((c) => ({
      canonical: String(c.canonical || ""),
      totalCount: Number(c.totalCount) || 0,
      ...(typeof c.respondentCount === "number"
        ? { respondentCount: c.respondentCount }
        : {}),
      category: String(c.category || ""),
    }));

  return {
    id: record.id,
    title: record.title,
    surveyQuestion: record.surveyQuestion,
    executiveSummary: record.executiveSummary,
    sourceLabel: record.sourceLabel,
    totalWordsRaw: record.totalWordsRaw,
    totalConnectorsRemoved: record.totalConnectorsRemoved,
    ...(typeof record.totalRespondents === "number"
      ? { totalRespondents: record.totalRespondents }
      : {}),
    clusterCount: clusters.length,
    topTerms: sortedTop,
    tags: sanitizeTags(record.tags),
    visibility: record.visibility === "private" ? "private" : "team",
    authorId: record.authorId,
    authorName: record.authorName,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const SAVED_ANALYSIS_CONSTRAINTS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX_LEN: 128,
  TITLE_MAX_LEN: 160,
  QUESTION_MAX_LEN: 500,
  SUMMARY_MAX_LEN: 1200,
  REPORT_MAX_LEN: 15000,
  SOURCE_MAX_LEN: 200,
  AUTHOR_NAME_MAX_LEN: 120,
  CLUSTERS_MAX_COUNT: 60,
};

/**
 * Sanitizes and truncates an outgoing analysis payload so it strictly adheres
 * to the volumetric boundaries declared in firebase-blueprint.json and firestore.rules.
 */
export function sanitizeSavedAnalysisPayload(input: {
  id?: string;
  title: string;
  surveyQuestion: string;
  executiveSummary: string;
  analyticalReport: string;
  sourceLabel: string;
  totalWordsRaw: number;
  totalConnectorsRemoved: number;
  totalRespondents?: number;
  clusters: WordCluster[];
  designConfig?: CloudDesignConfig;
  tags?: string[];
  step1Reflection?: string | null;
  sourceMode?: "interactions-2step" | "antigravity-sandbox";
  visibility?: "team" | "private";
  authorId: string;
  authorName: string;
}) {
  const safeId = (input.id || `analysis_${Date.now()}`)
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, SAVED_ANALYSIS_CONSTRAINTS.ID_MAX_LEN);

  const safeAuthorId =
    (input.authorId || "user_team")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, SAVED_ANALYSIS_CONSTRAINTS.ID_MAX_LEN) || "user_team";

  const safeClusters = (input.clusters || [])
    .slice(0, SAVED_ANALYSIS_CONSTRAINTS.CLUSTERS_MAX_COUNT)
    .map((c) => ({
      id: String(c.id || c.canonical).slice(0, 120),
      canonical: String(c.canonical || "Termo").slice(0, 100),
      totalCount: Math.max(0, Math.round(Number(c.totalCount) || 1)),
      ...(typeof c.respondentCount === "number" &&
      Number.isFinite(c.respondentCount)
        ? {
            respondentCount: Math.max(0, Math.round(c.respondentCount)),
            respondentPct:
              typeof c.respondentPct === "number" &&
              Number.isFinite(c.respondentPct)
                ? Math.min(100, Math.max(0, Math.round(c.respondentPct * 10) / 10))
                : undefined,
          }
        : {}),
      strategicScore: Math.min(
        100,
        Math.max(1, Math.round(Number(c.strategicScore) || 85))
      ),
      category: String(c.category || "Temas Estratégicos").slice(0, 80),
      rationale: String(
        c.strategicExplanation || c.rationale || ""
      ).slice(0, 900),
      strategicExplanation: String(
        c.strategicExplanation || c.rationale || ""
      ).slice(0, 900),
      synonyms: (c.synonyms || []).slice(0, 20).map((s) => ({
        word: String(s.word || "").slice(0, 60),
        count: Math.max(1, Math.round(Number(s.count) || 1)),
      })),
      contexts: (c.contexts || []).slice(0, 3).map((ctx) => String(ctx).slice(0, 240)),
      nuances: (c.nuances || []).slice(0, 4).map((n) => String(n).slice(0, 240)),
      subthemes: (c.subthemes || []).slice(0, 4).map((st) => ({
        label: String(st.label || "").slice(0, 100),
        weightLabel: String(st.weightLabel || "").slice(0, 50),
        description: String(st.description || "").slice(0, 200),
      })),
      associatedThemes: (c.associatedThemes || [])
        .slice(0, 4)
        .map((t) => String(t).slice(0, 80)),
    }));

  return {
    id: safeId,
    title:
      (input.title || "Análise de Pesquisa")
        .trim()
        .slice(0, SAVED_ANALYSIS_CONSTRAINTS.TITLE_MAX_LEN) ||
      "Análise de Pesquisa",
    surveyQuestion:
      (input.surveyQuestion || "Questão aberta da pesquisa")
        .trim()
        .slice(0, SAVED_ANALYSIS_CONSTRAINTS.QUESTION_MAX_LEN) ||
      "Questão aberta da pesquisa",
    executiveSummary:
      (input.executiveSummary || "Síntese executiva da análise.")
        .trim()
        .slice(0, SAVED_ANALYSIS_CONSTRAINTS.SUMMARY_MAX_LEN) ||
      "Síntese executiva da análise.",
    analyticalReport:
      (input.analyticalReport || "Relatório analítico fluido.")
        .trim()
        .slice(0, SAVED_ANALYSIS_CONSTRAINTS.REPORT_MAX_LEN) ||
      "Relatório analítico fluido.",
    sourceLabel:
      (input.sourceLabel || "Respostas Abertas")
        .trim()
        .slice(0, SAVED_ANALYSIS_CONSTRAINTS.SOURCE_MAX_LEN) ||
      "Respostas Abertas",
    totalWordsRaw: Math.max(
      0,
      Math.min(10000000, Math.round(Number(input.totalWordsRaw) || 0))
    ),
    totalConnectorsRemoved: Math.max(
      0,
      Math.min(10000000, Math.round(Number(input.totalConnectorsRemoved) || 0))
    ),
    ...(typeof input.totalRespondents === "number" &&
    Number.isFinite(input.totalRespondents) &&
    input.totalRespondents >= 0
      ? {
          totalRespondents: Math.min(
            10000000,
            Math.round(input.totalRespondents)
          ),
        }
      : {}),
    clusters:
      safeClusters.length > 0
        ? safeClusters
        : [
            {
              id: "cluster_default",
              canonical: "Análise Geral",
              totalCount: 1,
              strategicScore: 80,
              category: "Temas Estratégicos",
              rationale: "Conceito geral.",
              strategicExplanation: "Conceito geral.",
              synonyms: [{ word: "análise", count: 1 }],
              contexts: [],
              nuances: [],
              subthemes: [],
              associatedThemes: [],
            },
          ],
    ...(input.designConfig ? { designConfig: input.designConfig } : {}),
    tags: sanitizeTags(input.tags),
    ...(typeof input.step1Reflection === "string" &&
    input.step1Reflection.trim()
      ? { step1Reflection: input.step1Reflection.trim().slice(0, 4000) }
      : {}),
    ...(input.sourceMode === "interactions-2step" ||
    input.sourceMode === "antigravity-sandbox"
      ? { sourceMode: input.sourceMode }
      : {}),
    visibility: (input.visibility === "private" ? "private" : "team") as
      | "team"
      | "private",
    authorId: safeAuthorId,
    authorName:
      (input.authorName || "Analista")
        .trim()
        .slice(0, SAVED_ANALYSIS_CONSTRAINTS.AUTHOR_NAME_MAX_LEN) ||
      "Analista",
  };
}

/**
 * Formats a complete analysis as an editorial Markdown report (.md).
 */
export function formatAnalysisAsMarkdown(data: {
  title: string;
  surveyQuestion: string;
  executiveSummary: string;
  analyticalReport: string;
  sourceLabel: string;
  authorName?: string;
  createdAt?: string;
  clusters: WordCluster[];
}): string {
  const dateStr = data.createdAt
    ? new Date(data.createdAt).toLocaleString("pt-BR")
    : new Date().toLocaleString("pt-BR");

  const lines: string[] = [
    `# ${data.title}`,
    ``,
    `- **Plataforma:** LéxicoNuvem — Inteligência Qualitativa em Questões Abertas`,
    `- **Fonte dos Dados:** ${data.sourceLabel}`,
    `- **Responsável:** ${data.authorName || "Equipe"}`,
    `- **Data da Exportação:** ${dateStr}`,
    ``,
    `---`,
    ``,
    `## 1. Pergunta Geradora da Pesquisa (Contexto)`,
    `> "${data.surveyQuestion}"`,
    ``,
    `## 2. Síntese Executiva`,
    `${data.executiveSummary}`,
    ``,
    `## 3. Relatório Analítico Estratégico`,
    `${data.analyticalReport}`,
    ``,
    `---`,
    ``,
    `## 4. Conceitos da Nuvem de Palavras & Explicação Estratégica por Termo (${data.clusters.length} termos)`,
    ``,
  ];

  for (const [idx, c] of data.clusters.entries()) {
    const synList = (c.synonyms || [])
      .map((s) => `${s.word} (${s.count}x)`)
      .join(", ");
    const respondentBadge =
      typeof c.respondentCount === "number"
        ? ` · ${c.respondentCount} respondentes${
            typeof c.respondentPct === "number" ? ` (${c.respondentPct}%)` : ""
          }`
        : "";
    lines.push(
      `### ${idx + 1}. ${c.canonical} — ${c.totalCount} ocorrências${respondentBadge} [${c.category}]`
    );
    lines.push(
      `${c.strategicExplanation || c.rationale || "Termo estratégico extraído das respostas."}`
    );
    lines.push(`- **Sinônimos e variações aglutinados:** ${synList}`);
    if (c.subthemes && c.subthemes.length > 0) {
      lines.push(
        `- **Subtemas internos:** ${c.subthemes
          .map((st) => `${st.label}${st.weightLabel ? ` (${st.weightLabel})` : ""}: ${st.description}`)
          .join(" ; ")}`
      );
    }
    if (c.nuances && c.nuances.length > 0) {
      lines.push(`- **Nuances qualitativas:** ${c.nuances.join(" | ")}`);
    }
    if (c.associatedThemes && c.associatedThemes.length > 0) {
      lines.push(
        `- **Temas associados:** ${c.associatedThemes.join(", ")}`
      );
    }
    if (c.contexts && c.contexts.length > 0) {
      lines.push(
        `- **Exemplos de respostas reais:** ${c.contexts
          .map((q) => `"${q}"`)
          .join(" | ")}`
      );
    }
    lines.push(``);
  }

  return lines.join("\n");
}

/**
 * Formats a complete analysis as a structured UTF-8 CSV (with BOM for Excel / Google Sheets).
 */
export function formatAnalysisAsCompleteCsv(data: {
  title: string;
  surveyQuestion: string;
  clusters: WordCluster[];
}): string {
  const esc = (val: string | number) =>
    `"${String(val ?? "")
      .replace(/"/g, '""')
      .replace(/\r?\n/g, " ")}"`;

  const header = [
    "Posição",
    "Conceito Canônico",
    "Ocorrências Totais",
    "Respondentes Únicos",
    "% de Respondentes",
    "Eixo Temático",
    "Sinônimos Aglutinados",
    "Explicação Estratégica Fluida",
    "Subtemas Internos",
    "Nuances Qualitativas",
    "Temas Associados",
    "Exemplos de Respostas dos Leitores",
    "Pergunta da Pesquisa (Contexto)",
  ]
    .map(esc)
    .join(",");

  const rows = data.clusters.map((c, idx) => {
    const syns = (c.synonyms || [])
      .map((s) => `${s.word} (${s.count}x)`)
      .join("; ");
    const subthemesStr = (c.subthemes || [])
      .map((st) => `${st.label}${st.weightLabel ? ` (${st.weightLabel})` : ""}`)
      .join(" | ");
    const nuancesStr = (c.nuances || []).join(" | ");
    const associatedStr = (c.associatedThemes || []).join("; ");
    const quotes = (c.contexts || []).join(" | ");
    return [
      idx + 1,
      c.canonical,
      c.totalCount,
      typeof c.respondentCount === "number" ? c.respondentCount : "",
      typeof c.respondentPct === "number" ? `${c.respondentPct}%` : "",
      c.category,
      syns,
      c.strategicExplanation || c.rationale || "",
      subthemesStr,
      nuancesStr,
      associatedStr,
      quotes,
      data.surveyQuestion,
    ]
      .map(esc)
      .join(",");
  });

  return "\uFEFF" + [header, ...rows].join("\n");
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
