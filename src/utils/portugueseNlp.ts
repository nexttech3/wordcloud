export interface SynonymVariant {
  word: string;
  count: number;
}

export type StrategicCategory = string;

export interface ClusterSubtheme {
  label: string;
  weightLabel: string;
  description: string;
}

export interface StrategicAxisFinding {
  axisTitle: string;
  summary: string;
  dominantSubthemes: string[];
  editorialRecommendation: string;
}

export interface WordCluster {
  id: string;
  canonical: string;
  totalCount: number;
  respondentCount?: number;
  respondentPct?: number;
  strategicScore: number;
  category: string;
  rationale: string;
  strategicExplanation: string;
  synonyms: SynonymVariant[];
  contexts: string[];
  nuances: string[];
  subthemes: ClusterSubtheme[];
  associatedThemes: string[];
  pinned?: boolean;
}

export interface InteractionStepTrace {
  phase:
    | "stage1-agents"
    | "stage2-classifier"
    | "step1-reflection"
    | "step2-structuring"
    | "step3-report"
    | "antigravity-sandbox"
    | "dual-agent-dispatch"
    | "agent-qualitative"
    | "agent-quantitative"
    | "dual-agent-merge";
  stepType: string;
  title: string;
  detail: string;
  timestamp?: number;
}

export interface SurveyResponseRow {
  id: string;
  text: string;
}

export interface CorpusStats {
  totalWordsRaw: number;
  totalConnectorsRemoved: number;
  totalRespondents: number;
  removedConnectorsTop: { word: string; count: number }[];
}

export interface CorpusAnalysisResult {
  clusters: WordCluster[];
  totalWordsRaw: number;
  totalConnectorsRemoved: number;
  totalStrategicOccurrences: number;
  totalRespondents?: number;
  uniqueRawTermsMerged: number;
  removedConnectorsTop: { word: string; count: number }[];
  executiveSummary: string;
  analyticalReport: string;
  strategicFindings: StrategicAxisFinding[];
  step1Reflection?: string;
  interactionTraces?: InteractionStepTrace[];
  lastInteractionId?: string;
  sourceMode: "local-preview" | "interactions-2step" | "antigravity-sandbox";
}

export interface AnalysisConfig {
  systemPrompt: string;
  surveyQuestion: string;
  executionMode: "interactions-2step" | "antigravity-sandbox";
  minWordLength: number;
  minFrequency: number;
  maxClusters: number;
  customStopwords: string[];
}

export interface UploadedCsvFile {
  fileName: string;
  rawCsvContent: string;
  extractedResponsesText: string;
  responses: SurveyResponseRow[];
  detectedQuestion?: string;
  rowCount: number;
  sizeBytes: number;
}

// Comprehensive Portuguese connectors, prepositions, articles, pronouns, and conversational fillers
export const PT_CONNECTORS: ReadonlySet<string> = new Set([
  // Artigos e contrações
  "o", "a", "os", "as", "um", "uma", "uns", "umas",
  "do", "da", "dos", "das", "no", "na", "nos", "nas",
  "ao", "aos", "à", "às", "pelo", "pela", "pelos", "pelas",
  "num", "numa", "nuns", "numas", "dum", "duma", "duns", "dumas",
  "pro", "pra", "pros", "pras",
  // Preposições e locuções
  "de", "em", "por", "para", "com", "sem", "sob", "sobre",
  "ante", "após", "apos", "até", "ate", "contra", "desde", "entre",
  "perante", "trás", "tras", "mediante", "conforme", "segundo", "durante",
  "através", "atraves", "per", "afora", "consoante", "salvo", "exceto",
  // Conjunções e articuladores discursivos
  "e", "nem", "mas", "porém", "porem", "contudo", "todavia", "entretanto",
  "ou", "ora", "quer", "seja", "logo", "portanto", "pois", "assim",
  "então", "entao", "porque", "porquanto", "visto", "como", "embora",
  "conquanto", "ainda", "mesmo", "se", "caso", "quando", "enquanto",
  "sempre", "apenas", "mal", "que", "outrossim", "ademais", "além", "alem",
  "disso", "disto", "daquilo", "nisso", "nisto", "naquilo", "deste", "desta",
  "destes", "destas", "desse", "dessa", "desses", "dessas", "daquele", "daquela",
  "daqueles", "daquelas", "neste", "nesta", "nestes", "nestas", "nesse", "nessa",
  "nesses", "nessas", "naquele", "naquela", "naqueles", "naquelas",
  // Pronomes e marcadores de resposta aberta ("acho que", "para mim", "vocês")
  "eu", "tu", "ele", "ela", "nós", "nos", "vós", "vos", "eles", "elas",
  "me", "te", "se", "lhe", "lhes", "mim", "ti", "si", "comigo", "contigo",
  "consigo", "conosco", "convosco", "você", "voce", "vocês", "voces",
  "meu", "minha", "meus", "minhas", "teu", "tua", "teus", "tuas",
  "seu", "sua", "seus", "suas", "nosso", "nossa", "nossos", "nossas",
  "este", "esta", "estes", "estas", "isto", "esse", "essa", "esses", "essas",
  "isso", "aquele", "aquela", "aqueles", "aquelas", "aquilo",
  "qual", "quais", "cujo", "cuja", "cujos", "cujas", "quanto", "quanta",
  "quantos", "quantas", "quem", "onde", "aonde", "donde",
  "algum", "alguma", "alguns", "algumas", "nenhum", "nenhuma", "nenhuns",
  "todo", "toda", "todos", "todas", "tudo", "outro", "outra", "outros", "outras",
  "muito", "muita", "muitos", "muitas", "pouco", "pouca", "poucos", "poucas",
  "certo", "certa", "certos", "certas", "vários", "varios", "várias", "varias",
  "tanto", "tanta", "tantos", "tantas", "qualquer", "quaisquer", "alguém",
  "alguem", "ninguém", "ninguem", "nada", "cada", "algo", "ambos", "ambas",
  "tal", "tais", "mesmo", "mesma", "mesmos", "mesmas", "próprio", "proprio",
  "própria", "propria", "próprios", "proprios", "próprias", "proprias",
  // Advérbios e muletas conversacionais em respostas abertas
  "não", "nao", "sim", "talvez", "jamais", "nunca", "já", "ja", "agora",
  "hoje", "ontem", "amanhã", "amanha", "cedo", "tarde", "antes", "depois",
  "aqui", "ali", "aí", "ai", "lá", "la", "cá", "ca", "perto", "longe",
  "dentro", "fora", "acima", "abaixo", "bem", "mal", "melhor", "pior",
  "também", "tambem", "inclusive", "somente", "só", "so", "quase",
  "demais", "bastante", "mais", "menos", "tão", "tao", "quão", "quao",
  "acho", "acha", "acham", "acredito", "penso", "opinião", "opiniao",
  "tipo", "coisa", "coisas", "forma", "formas", "modo", "modos", "maneira",
  "ponto", "pontos", "parte", "partes", "lado", "lados", "vez", "vezes",
  // Verbos auxiliares e de ligação
  "ser", "sou", "é", "somos", "são", "sao", "era", "eram", "foi", "foram",
  "será", "sera", "serão", "serao", "seja", "sejam", "sendo", "sido", "fosse",
  "seria", "seriam",
  "estar", "estou", "está", "esta", "estamos", "estão", "estao", "estava",
  "estavam", "esteve", "estiveram", "estando", "estado",
  "ter", "tenho", "tem", "têm", "temos", "tinha", "tinham", "teve", "tiveram",
  "terá", "tera", "tendo", "tido", "tenha", "tenham",
  "haver", "há", "ha", "havia", "haviam", "houve", "havendo", "haja",
  "fazer", "faz", "fazem", "fez", "fizeram", "fazendo", "feito", "faça",
  "poder", "pode", "podem", "pôde", "pude", "podia", "podiam", "podendo", "possa",
  "dever", "deve", "devem", "devia", "deviam", "devendo", "deva",
  "ir", "vai", "vão", "vao", "ia", "iam", "indo",
  "vir", "vem", "vêm", "vinha", "veio", "vieram", "vindo",
  "dar", "dá", "dão", "dao", "deu", "deram", "dando", "dado",
  "ficar", "fica", "ficam", "ficou", "ficaram", "ficando",
  "dizer", "diz", "dizem", "disse", "disseram", "dizendo", "dito",
  "ver", "vê", "ve", "veem", "viu", "viram", "vendo",
  "saber", "sabe", "sabem", "soube", "sabendo",
  "querer", "quer", "querem", "quis", "querendo", "gostaria",
  "precisar", "precisa", "precisam", "precisamos",
  "especialmente", "muitas", "muitos", "outro", "outra", "além",
  // Muletas e palavras genéricas comuns em pesquisas abertas
  "etc", "grande", "grandes", "maior", "maiores", "menor", "menores",
  "tema", "temas", "questão", "questao", "questões", "questoes",
  "relação", "relacao", "relações", "relacoes", "pessoa", "pessoas",
  "assunto", "assuntos", "problema", "problemas", "situação", "situacao",
  "sobretudo", "principalmente", "basicamente", "realmente", "atualmente",
  "geralmente", "exemplo", "exemplos", "caso", "casos", "ligado", "ligada",
  "ligados", "ligadas", "avanço", "avanco", "diante", "frente", "cerca",
]);

export function stripAccents(str: string): string {
  return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Lightweight morphological stemmer in Portuguese for singular/plural & suffix grouping
 * during the fast local pre-count before the 2-step Gemini Interactions API reflection.
 */
export function normalizePortugueseStem(word: string): string {
  let clean = stripAccents(word.toLowerCase().trim());
  if (clean.length <= 3) return clean;

  if (clean.endsWith("oes") || clean.endsWith("aes")) {
    clean = clean.slice(0, -3) + "ao";
  } else if (clean.endsWith("ais") && clean.length > 4) {
    clean = clean.slice(0, -3) + "al";
  } else if (clean.endsWith("eis") && clean.length > 4) {
    clean = clean.slice(0, -3) + "el";
  } else if (clean.endsWith("ois") && clean.length > 4) {
    clean = clean.slice(0, -3) + "ol";
  } else if (clean.endsWith("ns") && clean.length > 3) {
    clean = clean.slice(0, -2) + "m";
  } else if (clean.endsWith("res") && clean.length > 4) {
    clean = clean.slice(0, -2);
  } else if (clean.endsWith("zes") && clean.length > 4) {
    clean = clean.slice(0, -2);
  } else if (clean.endsWith("s") && !clean.endsWith("ss") && clean.length > 3) {
    clean = clean.slice(0, -1);
  }

  return clean;
}

export function formatTitleCasePt(word: string): string {
  if (!word) return "";
  if (word.toUpperCase() === word && word.length <= 4) return word.toUpperCase();
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function formatPhraseTitleCasePt(phrase: string): string {
  return phrase
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => formatTitleCasePt(part))
    .join(" ");
}

const TOKEN_MATCH_REGEX = /[A-Za-zÀ-ÖØ-öø-ÿ]{2,}(?:-[A-Za-zÀ-ÖØ-öø-ÿ]{2,})?/g;

export function isPortugueseStopword(word: string): boolean {
  const lower = word.toLowerCase().trim();
  if (!lower) return true;
  const noAccent = stripAccents(lower);
  return PT_CONNECTORS.has(lower) || PT_CONNECTORS.has(noAccent);
}

export function sentenceMatchesWords(
  sentence: string,
  targetWords: string[]
): boolean {
  const tokens = sentence.match(TOKEN_MATCH_REGEX);
  if (!tokens || tokens.length === 0) return false;
  const stemSet = new Set(tokens.map((t) => normalizePortugueseStem(t)));

  for (const rawTarget of targetWords) {
    const parts = rawTarget.match(TOKEN_MATCH_REGEX);
    if (!parts || parts.length === 0) continue;
    if (parts.every((p) => stemSet.has(normalizePortugueseStem(p)))) {
      return true;
    }
  }
  return false;
}

export function inferCategory(_canonical: string): string {
  return "Sem classificação";
}

/**
 * Splits pasted plain text into respondent rows using a single consistent rule:
 * blank lines (\n\s*\n+) when present, otherwise single line breaks (\n+).
 */
export function splitPastedResponses(rawText: string): SurveyResponseRow[] {
  const trimmedText = (rawText || "").trim();
  if (!trimmedText) return [];
  const parts = (
    /\n\s*\n/.test(trimmedText)
      ? trimmedText.split(/\n\s*\n+/)
      : trimmedText.split(/\n+/)
  )
    .map((r) => r.trim())
    .filter((r) => r.length > 1);

  return parts.map((text, idx) => ({
    id: String(idx + 1),
    text,
  }));
}

/**
 * Computes strictly factual raw counts (words, connectors removed, respondent rows)
 * without generating any fixed themes, categories, or synthetic analytical prose.
 * Accepts either structured CSV rows (preserving internal multi-paragraph breaks)
 * or raw pasted text.
 */
export function computeCorpusStats(
  input: string | string[] | SurveyResponseRow[],
  customStopwords: string[] = [],
  minWordLength = 3
): CorpusStats {
  const customStopSet = new Set(
    customStopwords
      .map((w) => stripAccents(w.toLowerCase().trim()))
      .filter(Boolean)
  );

  const responses: string[] = Array.isArray(input)
    ? input
        .map((r) => (typeof r === "string" ? r : r?.text || "").trim())
        .filter((r) => r.length > 1)
    : splitPastedResponses(input || "").map((r) => r.text);

  let totalWordsRaw = 0;
  let totalConnectorsRemoved = 0;
  const connectorCounts = new Map<string, number>();

  for (const respText of responses) {
    const respTokens = respText.match(TOKEN_MATCH_REGEX) || [];
    totalWordsRaw += respTokens.length;

    for (const rawToken of respTokens) {
      const lowerOrig = rawToken.toLowerCase();
      const normNoAccent = stripAccents(lowerOrig);

      if (
        PT_CONNECTORS.has(lowerOrig) ||
        PT_CONNECTORS.has(normNoAccent) ||
        customStopSet.has(lowerOrig) ||
        customStopSet.has(normNoAccent) ||
        lowerOrig.length < minWordLength
      ) {
        totalConnectorsRemoved++;
        if (lowerOrig.length >= 2) {
          connectorCounts.set(
            lowerOrig,
            (connectorCounts.get(lowerOrig) || 0) + 1
          );
        }
      }
    }
  }

  const removedConnectorsTop = Array.from(connectorCounts.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 18);

  return {
    totalWordsRaw,
    totalConnectorsRemoved,
    totalRespondents: responses.length,
    removedConnectorsTop,
  };
}

/**
 * Extracts data-driven co-occurring sub-themes, factual nuances, and associated terms
 * directly from the sentences mentioning a given cluster (without hardcoded domain templates).
 */
export function extractContextualNuancesForCluster(
  canonical: string,
  category: string,
  matchingSentences: string[],
  _allSentences: string[] = [],
  excludeWords: string[] = []
): {
  nuances: string[];
  subthemes: ClusterSubtheme[];
  associatedThemes: string[];
  strategicExplanation: string;
} {
  const totalMatches = matchingSentences.length;
  if (totalMatches === 0) {
    return {
      nuances: [
        `Termo contabilizado na pré-contagem dentro do eixo ${category} sem trechos completos correspondentes.`,
      ],
      subthemes: [
        {
          label: `Foco em ${canonical}`,
          weightLabel: "0 trechos",
          description:
            "Execute a análise com IA para interpretar este conceito a partir das respostas.",
        },
      ],
      associatedThemes: [],
      strategicExplanation: `O conceito "${canonical}" (eixo ${category}) foi contabilizado na pré-contagem sem frases completas correspondentes no filtro local. Execute os agentes de IA para análise contextual aprofundada.`,
    };
  }

  const excludedStems = new Set<string>();
  for (const src of [canonical, ...excludeWords]) {
    const parts = src.match(TOKEN_MATCH_REGEX) || [];
    for (const p of parts) {
      excludedStems.add(normalizePortugueseStem(p));
    }
  }

  interface CoocEntry {
    key: string;
    isBigram: boolean;
    stems: string[];
    count: number;
    surfaceCounts: Map<string, number>;
    sampleQuote: string;
  }

  const coocMap = new Map<string, CoocEntry>();

  const recordCooc = (
    key: string,
    isBigram: boolean,
    stems: string[],
    surface: string,
    quote: string,
    seenInSentence: Set<string>
  ) => {
    if (seenInSentence.has(key)) return;
    seenInSentence.add(key);

    let entry = coocMap.get(key);
    if (!entry) {
      const compactQuote =
        quote.length > 140 ? quote.slice(0, 137) + "..." : quote;
      entry = {
        key,
        isBigram,
        stems,
        count: 0,
        surfaceCounts: new Map<string, number>(),
        sampleQuote: compactQuote,
      };
      coocMap.set(key, entry);
    }
    entry.count += 1;
    const lowerSurface = surface.toLowerCase();
    entry.surfaceCounts.set(
      lowerSurface,
      (entry.surfaceCounts.get(lowerSurface) || 0) + 1
    );
  };

  for (const sentence of matchingSentences) {
    const seenInSentence = new Set<string>();
    const tokensWithPos: {
      raw: string;
      stem: string;
      start: number;
      end: number;
      valid: boolean;
    }[] = [];

    for (const m of sentence.matchAll(TOKEN_MATCH_REGEX)) {
      const raw = m[0];
      const start = m.index ?? 0;
      const end = start + raw.length;
      const stem = normalizePortugueseStem(raw);
      const valid =
        raw.length >= 3 &&
        !isPortugueseStopword(raw) &&
        !excludedStems.has(stem);
      tokensWithPos.push({ raw, stem, start, end, valid });
    }

    for (let i = 0; i < tokensWithPos.length; i++) {
      const curr = tokensWithPos[i];
      if (!curr.valid) continue;

      recordCooc(
        `uni:${curr.stem}`,
        false,
        [curr.stem],
        curr.raw,
        sentence,
        seenInSentence
      );

      if (i > 0) {
        const prev = tokensWithPos[i - 1];
        if (prev.valid && prev.stem !== curr.stem) {
          const gap = sentence.slice(prev.end, curr.start);
          if (/^\s+$/.test(gap)) {
            recordCooc(
              `bi:${prev.stem} ${curr.stem}`,
              true,
              [prev.stem, curr.stem],
              `${prev.raw} ${curr.raw}`,
              sentence,
              seenInSentence
            );
          }
        }
      }
    }
  }

  const allEntries = Array.from(coocMap.values());
  if (allEntries.length === 0) {
    return {
      nuances: [
        `Menções a "${canonical}" aparecem de forma isolada nos trechos analisados.`,
      ],
      subthemes: [
        {
          label: `Foco Central em ${canonical}`,
          weightLabel: `${totalMatches} ${totalMatches === 1 ? "trecho" : "trechos"}`,
          description: `Recorrência direta dentro do eixo "${category}" sem termos coocorrentes frequentes.`,
        },
      ],
      associatedThemes: [],
      strategicExplanation: `Nos ${totalMatches} ${totalMatches === 1 ? "trecho" : "trechos"} com "${canonical}" (eixo ${category}), o termo aparece sem coocorrências secundárias relevantes na pré-contagem local. Clique em "Aprofundar com IA" para síntese qualitativa.`,
    };
  }

  const minThreshold =
    totalMatches >= 15
      ? Math.max(2, Math.ceil(totalMatches * 0.04))
      : totalMatches >= 4
        ? 2
        : 1;

  let filtered = allEntries.filter((e) => e.count >= minThreshold);
  if (filtered.length < 3 && totalMatches >= 4) {
    filtered = allEntries.filter((e) => e.count >= 2);
  }
  if (filtered.length === 0) {
    filtered = allEntries;
  }

  filtered.sort(
    (a, b) =>
      b.count - a.count ||
      Number(b.isBigram) - Number(a.isBigram) ||
      a.key.localeCompare(b.key)
  );

  // Deduplicate unigrams already covered by a higher-ranked bigram
  const coveredStems = new Set<string>();
  const topCandidates: {
    label: string;
    count: number;
    pct: number;
    sampleQuote: string;
  }[] = [];

  for (const entry of filtered) {
    if (!entry.isBigram && coveredStems.has(entry.stems[0])) {
      continue;
    }

    let bestSurface = entry.stems.join(" ");
    let bestSurfaceCount = -1;
    for (const [surface, c] of entry.surfaceCounts.entries()) {
      if (c > bestSurfaceCount) {
        bestSurfaceCount = c;
        bestSurface = surface;
      }
    }

    if (entry.isBigram) {
      entry.stems.forEach((s) => coveredStems.add(s));
    }

    const pct = Math.round((entry.count / totalMatches) * 1000) / 10;
    topCandidates.push({
      label: formatPhraseTitleCasePt(bestSurface),
      count: entry.count,
      pct,
      sampleQuote: entry.sampleQuote,
    });

    if (topCandidates.length >= 6) break;
  }

  const subthemes: ClusterSubtheme[] = topCandidates.slice(0, 4).map((item) => ({
    label: item.label,
    weightLabel:
      totalMatches === 1
        ? "1 trecho"
        : `${item.count} de ${totalMatches} trechos (${item.pct}%)`,
    description: `Exemplo nas respostas: "${item.sampleQuote}"`,
  }));

  const associatedThemes = topCandidates.slice(0, 5).map((item) => item.label);

  const nuances = topCandidates.slice(0, 3).map((item) =>
    totalMatches === 1
      ? `No trecho com "${canonical}", o termo aparece ligado diretamente a "${item.label}".`
      : `Em ${item.pct}% dos trechos com "${canonical}" (${item.count} de ${totalMatches}), o termo coocorre com "${item.label}".`
  );

  const topSummaryList = topCandidates
    .slice(0, 4)
    .map((item) =>
      totalMatches > 1
        ? `${item.label} (${item.count}x · ${item.pct}%)`
        : item.label
    )
    .join(", ");

  const strategicExplanation = `Nos ${totalMatches} ${totalMatches === 1 ? "trecho que menciona" : "trechos que mencionam"} "${canonical}" (eixo ${category}), os termos mais associados nas respostas são: ${topSummaryList}. (Pré-contagem estatística local — clique em "Aprofundar com IA" ou "Executar Análise Completa" para a interpretação qualitativa.)`;

  return {
    nuances,
    subthemes,
    associatedThemes,
    strategicExplanation,
  };
}

/**
 * Builds a macro-level strategic breakdown by thematic axis from the active clusters.
 */
export function buildGeneralStrategicFindings(
  clusters: WordCluster[]
): StrategicAxisFinding[] {
  const byCategory = new Map<string, WordCluster[]>();
  for (const c of clusters) {
    const cat = c.category || "Temas Estratégicos";
    const list = byCategory.get(cat) || [];
    list.push(c);
    byCategory.set(cat, list);
  }

  const findings: (StrategicAxisFinding & { _totalMentions: number })[] = [];

  for (const [axisTitle, group] of byCategory.entries()) {
    const totalMentions = group.reduce((acc, c) => acc + c.totalCount, 0);
    const topTerms = group
      .slice(0, 4)
      .map((c) => `${c.canonical} (${c.totalCount}x)`);
    const subthemeLabels = Array.from(
      new Set(
        group.flatMap((c) =>
          (c.subthemes || []).map((st) => st.label)
        )
      )
    ).slice(0, 4);

    const recommendation =
      subthemeLabels.length > 0
        ? `investigar os vínculos entre ${subthemeLabels.slice(0, 3).join(", ")} dentro do eixo ${axisTitle}.`
        : `aprofundar com os agentes de IA as demandas reunidas em ${topTerms.join(", ")}.`;

    findings.push({
      axisTitle,
      summary: `Concentra ${totalMentions} ocorrências aglutinadas em ${group.length} conceitos estratégicos (${topTerms.join(", ")}).`,
      dominantSubthemes:
        subthemeLabels.length > 0
          ? subthemeLabels
          : group.slice(0, 3).map((c) => c.canonical),
      editorialRecommendation: recommendation,
      _totalMentions: totalMentions,
    });
  }

  return findings
    .sort((a, b) => b._totalMentions - a._totalMentions)
    .slice(0, 4)
    .map(({ _totalMentions: _, ...rest }) => rest);
}

/**
 * Generates a cohesive, fluid editorial report in natural paragraphs from the clusters and findings.
 */
export function buildFluidAnalyticalReport(
  clusters: WordCluster[],
  findings: StrategicAxisFinding[],
  surveyQuestion: string
): string {
  if (clusters.length === 0) {
    return "Nenhum termo estratégico encontrado para compor o relatório analítico.";
  }

  const topConcepts = clusters
    .slice(0, 5)
    .map((c) => `${c.canonical} (${c.totalCount}x)`)
    .join(", ");

  const paragraphs: string[] = [];

  paragraphs.push(
    `Em resposta à questão "${surveyQuestion}", a leitura agregada das respostas dos leitores destaca como núcleos mais recorrentes: ${topConcepts}.`
  );

  for (const f of findings) {
    paragraphs.push(
      `No eixo de ${f.axisTitle}, os relatos convergem em torno de ${f.dominantSubthemes
        .join(", ")
        .toLowerCase()}. ${f.summary} Como direcionamento prático para a cobertura, destaca-se a importância de ${
        f.editorialRecommendation.charAt(0).toLowerCase() +
        f.editorialRecommendation.slice(1)
      }`
    );
  }

  paragraphs.push(
    `Nota: Esta é a leitura preliminar instantânea. Clique em "Executar Análise Completa" para que os 2 agentes em paralelo leiam todas as respostas, aglutinem os sinônimos contextuais e redijam o relatório estratégico aprofundado.`
  );

  return paragraphs.join("\n\n");
}

/**
 * Performs fast deterministic connector removal and morphological plural/singular pre-counting
 * in Portuguese. Used both for instant preview and to supply exact token counts to the 2-step
 * Gemini Interactions API pipeline.
 */
export function analyzePortugueseCorpus(
  text: string,
  config: AnalysisConfig
): CorpusAnalysisResult {
  const customStopSet = new Set(
    config.customStopwords
      .map((w) => stripAccents(w.toLowerCase().trim()))
      .filter(Boolean)
  );

  const trimmedText = text.trim();
  const responses = trimmedText
    ? (/\n\s*\n/.test(trimmedText)
        ? trimmedText.split(/\n\s*\n+/)
        : trimmedText.split(/\n+/)
      )
        .map((r) => r.trim())
        .filter((r) => r.length > 1)
    : [];
  const totalRespondents = responses.length;

  const sentences = text
    .split(/(?<=[.!?;\n])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);

  const sentenceTokenIndex = sentences.map((s) => {
    const tokens = s.match(TOKEN_MATCH_REGEX) || [];
    return {
      text: s,
      stems: new Set(tokens.map((t) => normalizePortugueseStem(t))),
    };
  });

  let totalWordsRaw = 0;
  let totalConnectorsRemoved = 0;
  const connectorCounts = new Map<string, number>();

  interface StemAccumulator {
    totalCount: number;
    variantCounts: Map<string, number>;
    respondentIndices: Set<number>;
  }

  const stemMap = new Map<string, StemAccumulator>();
  const TOKEN_REGEX = /[A-Za-zÀ-ÖØ-öø-ÿ]{2,}(?:-[A-Za-zÀ-ÖØ-öø-ÿ]{2,})?/g;

  responses.forEach((respText, respIdx) => {
    const respTokens = respText.match(TOKEN_REGEX) || [];
    totalWordsRaw += respTokens.length;

    for (const rawToken of respTokens) {
      const lowerOrig = rawToken.toLowerCase();
      const normNoAccent = stripAccents(lowerOrig);

      if (
        PT_CONNECTORS.has(lowerOrig) ||
        PT_CONNECTORS.has(normNoAccent) ||
        customStopSet.has(lowerOrig) ||
        customStopSet.has(normNoAccent) ||
        lowerOrig.length < config.minWordLength
      ) {
        totalConnectorsRemoved++;
        if (lowerOrig.length >= 2) {
          connectorCounts.set(
            lowerOrig,
            (connectorCounts.get(lowerOrig) || 0) + 1
          );
        }
        continue;
      }

      const stemKey = normalizePortugueseStem(lowerOrig);
      let acc = stemMap.get(stemKey);
      if (!acc) {
        acc = {
          totalCount: 0,
          variantCounts: new Map<string, number>(),
          respondentIndices: new Set<number>(),
        };
        stemMap.set(stemKey, acc);
      }

      acc.totalCount += 1;
      acc.respondentIndices.add(respIdx);
      acc.variantCounts.set(
        lowerOrig,
        (acc.variantCounts.get(lowerOrig) || 0) + 1
      );
    }
  });

  const allClusters: WordCluster[] = [];
  let uniqueRawTermsMerged = 0;
  let totalStrategicOccurrences = 0;

  for (const [stemKey, acc] of stemMap.entries()) {
    if (acc.totalCount < config.minFrequency) continue;

    const sortedVariants: SynonymVariant[] = Array.from(
      acc.variantCounts.entries()
    )
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));

    uniqueRawTermsMerged += sortedVariants.length;
    totalStrategicOccurrences += acc.totalCount;

    const respondentCount = acc.respondentIndices.size;
    const respondentPct =
      totalRespondents > 0
        ? Math.round((respondentCount / totalRespondents) * 1000) / 10
        : 0;

    const topWord = sortedVariants[0]?.word || stemKey;
    const canonical = formatTitleCasePt(topWord);
    const category = inferCategory(topWord);

    const matchingSentences: string[] = [];
    for (const sEntry of sentenceTokenIndex) {
      if (sEntry.stems.has(stemKey)) {
        matchingSentences.push(sEntry.text);
      }
    }

    const contexts = matchingSentences
      .slice(0, 3)
      .map((s) => (s.length > 210 ? s.slice(0, 207) + "..." : s));

    const extracted = extractContextualNuancesForCluster(
      canonical,
      category,
      matchingSentences,
      sentences,
      sortedVariants.map((v) => v.word)
    );

    allClusters.push({
      id: `stem:${stemKey}`,
      canonical,
      totalCount: acc.totalCount,
      respondentCount,
      respondentPct,
      strategicScore: Math.min(100, 70 + acc.totalCount * 5),
      category,
      rationale: extracted.strategicExplanation,
      strategicExplanation: extracted.strategicExplanation,
      synonyms: sortedVariants,
      contexts,
      nuances: extracted.nuances,
      subthemes: extracted.subthemes,
      associatedThemes: extracted.associatedThemes,
    });
  }

  allClusters.sort(
    (a, b) =>
      b.totalCount - a.totalCount || a.canonical.localeCompare(b.canonical)
  );

  const finalClusters = allClusters.slice(0, config.maxClusters);

  const removedConnectorsTop = Array.from(connectorCounts.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 18);

  const strategicFindings = buildGeneralStrategicFindings(finalClusters);
  const analyticalReport = buildFluidAnalyticalReport(
    finalClusters,
    strategicFindings,
    config.surveyQuestion
  );

  const executiveSummary =
    finalClusters.length > 0
      ? `Pré-contagem concluída (${totalWordsRaw.toLocaleString("pt-BR")} palavras lidas em ${totalRespondents.toLocaleString("pt-BR")} ${totalRespondents === 1 ? "resposta" : "respostas"}, ${totalConnectorsRemoved.toLocaleString("pt-BR")} conectores removidos). Clique em qualquer termo na nuvem para ler o que ele reúne ou clique em "Executar Análise Completa" para aglutinar os sinônimos e gerar o relatório estratégico.`
      : "Nenhum termo atingiu a frequência mínima configurada.";

  return {
    clusters: finalClusters,
    totalWordsRaw,
    totalConnectorsRemoved,
    totalStrategicOccurrences,
    totalRespondents,
    uniqueRawTermsMerged,
    removedConnectorsTop,
    executiveSummary,
    analyticalReport,
    strategicFindings,
    sourceMode: "local-preview",
  };
}

/**
 * Merges two clusters manually when the user chooses to agglutinate cluster B into cluster A.
 */
export function mergeTwoClusters(
  clusters: WordCluster[],
  targetId: string,
  sourceId: string
): WordCluster[] {
  if (targetId === sourceId) return clusters;
  const target = clusters.find((c) => c.id === targetId);
  const source = clusters.find((c) => c.id === sourceId);
  if (!target || !source) return clusters;

  const mergedVariantMap = new Map<string, number>();
  for (const v of target.synonyms) {
    mergedVariantMap.set(v.word, (mergedVariantMap.get(v.word) || 0) + v.count);
  }
  for (const v of source.synonyms) {
    mergedVariantMap.set(v.word, (mergedVariantMap.get(v.word) || 0) + v.count);
  }

  const mergedSynonyms = Array.from(mergedVariantMap.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count);

  const mergedTotal = target.totalCount + source.totalCount;
  const mergedRespondents =
    typeof target.respondentCount === "number" ||
    typeof source.respondentCount === "number"
      ? Math.max(target.respondentCount || 0, source.respondentCount || 0)
      : undefined;
  const mergedContexts = Array.from(
    new Set([...target.contexts, ...source.contexts])
  ).slice(0, 4);
  const mergedNuances = Array.from(
    new Set([...(target.nuances || []), ...(source.nuances || [])])
  ).slice(0, 5);
  const mergedSubthemes = [
    ...(target.subthemes || []),
    ...(source.subthemes || []),
  ].slice(0, 5);
  const mergedAssociated = Array.from(
    new Set([
      ...(target.associatedThemes || []),
      ...(source.associatedThemes || []),
    ])
  ).slice(0, 5);

  const updatedTarget: WordCluster = {
    ...target,
    totalCount: mergedTotal,
    ...(mergedRespondents !== undefined
      ? { respondentCount: mergedRespondents }
      : {}),
    strategicScore: Math.min(
      100,
      Math.max(target.strategicScore, source.strategicScore) + 3
    ),
    synonyms: mergedSynonyms,
    contexts: mergedContexts,
    nuances: mergedNuances,
    subthemes: mergedSubthemes,
    associatedThemes: mergedAssociated,
    strategicExplanation: `${target.strategicExplanation} (Aglutinado manualmente com "${source.canonical}").`,
    rationale: `Aglutinado manualmente com "${source.canonical}". Consolida ${mergedSynonyms.length} variantes semânticas.`,
  };

  return clusters
    .filter((c) => c.id !== sourceId)
    .map((c) => (c.id === targetId ? updatedTarget : c))
    .sort((a, b) => b.totalCount - a.totalCount);
}

/**
 * Parses an RFC 4180 CSV string respecting embedded newlines and escaped double quotes (`""`)
 * inside quoted cells. When `delimiter` is null, splits rows only (single-column mode).
 */
function parseRfc4180Records(raw: string, delimiter: string | null): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let atCellStart = true;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (atCellStart && ch === '"') {
      inQuotes = true;
      atCellStart = false;
      continue;
    }

    if (delimiter !== null && ch === delimiter) {
      row.push(cell.trim());
      cell = "";
      atCellStart = true;
      continue;
    }

    if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = "";
      atCellStart = true;
      continue;
    }

    atCellStart = false;
    cell += ch;
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

/**
 * Parses a CSV (or TXT) file exported from Google Forms, Typeform, or spreadsheets.
 * Supports RFC 4180 multiline quoted cells, automatically separates the header row (1st row)
 * into `detectedQuestion`, and extracts all open-ended reader responses into `responsesText`
 * (auto-selecting the text-richest column if the CSV contains Timestamp/ID columns).
 */
export function parseSurveyCsvOrText(
  rawContent: string,
  fileName = ""
): {
  detectedQuestion?: string;
  responsesText: string;
  importedRowCount: number;
  responses?: string[];
  structuredResponses: SurveyResponseRow[];
} {
  const normalized = rawContent
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();
  if (!normalized) {
    return {
      responsesText: "",
      importedRowCount: 0,
      responses: [],
      structuredResponses: [],
    };
  }

  const isCsvFile = fileName.toLowerCase().endsWith(".csv");
  const singleColRecords = parseRfc4180Records(normalized, null);

  if (singleColRecords.length < 2) {
    const structured = splitPastedResponses(normalized);
    const fallbackResponses = structured.map((r) => r.text);
    return {
      responsesText: normalized,
      importedRowCount: fallbackResponses.length,
      responses: fallbackResponses,
      structuredResponses: structured,
    };
  }

  // Detect delimiter (, vs ;) outside quotes on the first record
  const firstRecordRaw = singleColRecords[0][0] || "";
  const semicolonCount = (firstRecordRaw.match(/;/g) || []).length;
  const commaCount = (firstRecordRaw.match(/,/g) || []).length;
  const delimiter = semicolonCount > commaCount ? ";" : ",";

  if (isCsvFile || firstRecordRaw.includes("?")) {
    const parsedRows = parseRfc4180Records(normalized, delimiter);
    const headerCells = parsedRows[0] || [];
    const dataRows = parsedRows.slice(1);

    // Determine if this is genuinely a multi-column CSV (consistent column count across rows)
    // vs. a single-column CSV where line 1 is the question and commas are just normal sentence punctuation
    const matchingColCountRows = dataRows.filter(
      (r) => r.length === headerCells.length
    ).length;
    const isConsistentMultiColumn =
      headerCells.length > 1 &&
      dataRows.length > 0 &&
      matchingColCountRows / dataRows.length >= 0.75;

    if (!isConsistentMultiColumn) {
      // Single-column CSV: 1st record is the entire question header, records 2..N are the reader responses
      const fullFirstLineQuestion = singleColRecords[0][0]?.trim() || "";
      const singleColResponses = singleColRecords
        .slice(1)
        .map((r) => (r[0] || "").trim())
        .filter((cell) => cell.length > 1);

      if (fullFirstLineQuestion && singleColResponses.length > 0) {
        const structured: SurveyResponseRow[] = singleColResponses.map(
          (text, idx) => ({
            id: String(idx + 1),
            text,
          })
        );
        return {
          detectedQuestion: fullFirstLineQuestion,
          responsesText: singleColResponses.join("\n\n"),
          importedRowCount: singleColResponses.length,
          responses: singleColResponses,
          structuredResponses: structured,
        };
      }
    }

    // Multi-column CSV (e.g. Timestamp, ID, Open Question): pick the column with highest average text length
    let bestColIndex = 0;
    if (headerCells.length > 1) {
      let bestScore = -1;
      for (let col = 0; col < headerCells.length; col++) {
        let totalLen = 0;
        let nonEmpty = 0;
        for (const row of dataRows) {
          const val = row[col] || "";
          // Ignore pure timestamps or numeric IDs
          if (val && !/^\d{4}[-/]\d{2}[-/]\d{2}/.test(val) && !/^\d+$/.test(val)) {
            totalLen += val.length;
            nonEmpty++;
          }
        }
        const avgLen = nonEmpty > 0 ? totalLen / nonEmpty : 0;
        if (avgLen > bestScore) {
          bestScore = avgLen;
          bestColIndex = col;
        }
      }
    }

    // Detect an optional ID column in multi-column CSVs
    let idColIndex = -1;
    if (headerCells.length > 1) {
      idColIndex = headerCells.findIndex(
        (h, col) =>
          col !== bestColIndex &&
          /^(id|id_respondente|respondent_id|codigo|código|num|n[º°]?|#)$/i.test(
            (h || "").trim()
          )
      );
      if (idColIndex === -1) {
        const activeRows = dataRows.filter(
          (row) => (row[bestColIndex] || "").trim().length > 1
        );
        for (let col = 0; col < headerCells.length; col++) {
          if (col === bestColIndex) continue;
          const seenVals = new Set<string>();
          let shortNonEmpty = 0;
          for (const row of activeRows) {
            const v = (row[col] || "").trim();
            if (v && v.length <= 32 && !/\s/.test(v)) {
              shortNonEmpty++;
              seenVals.add(v);
            }
          }
          if (
            activeRows.length > 0 &&
            shortNonEmpty / activeRows.length >= 0.85 &&
            seenVals.size === shortNonEmpty
          ) {
            idColIndex = col;
            break;
          }
        }
      }
    }

    const candidateHeader = (headerCells[bestColIndex] || "").trim();
    const seenIds = new Set<string>();
    const structuredResponses: SurveyResponseRow[] = [];
    for (let i = 0; i < dataRows.length; i++) {
      const text = (dataRows[i][bestColIndex] || "").trim();
      if (text.length <= 1) continue;
      const rawId = idColIndex >= 0 ? (dataRows[i][idColIndex] || "").trim() : "";
      let uniqueId = rawId || String(structuredResponses.length + 1);
      if (seenIds.has(uniqueId)) {
        uniqueId = `${uniqueId}_${structuredResponses.length + 1}`;
      }
      seenIds.add(uniqueId);
      structuredResponses.push({ id: uniqueId, text });
    }
    const extractedResponses = structuredResponses.map((r) => r.text);

    if (candidateHeader && extractedResponses.length > 0) {
      return {
        detectedQuestion: candidateHeader,
        responsesText: extractedResponses.join("\n\n"),
        importedRowCount: extractedResponses.length,
        responses: extractedResponses,
        structuredResponses,
      };
    }
  }

  const plainLines = singleColRecords
    .map((r) => (r[0] || "").trim())
    .filter(Boolean);
  const structuredPlain = plainLines.map((text, idx) => ({
    id: String(idx + 1),
    text,
  }));
  return {
    responsesText: plainLines.join("\n\n") || normalized,
    importedRowCount: plainLines.length,
    responses: plainLines,
    structuredResponses: structuredPlain,
  };
}

export interface AuditedClusterOutput {
  canonical: string;
  totalCount: number;
  respondentCount: number;
  respondentPct: number;
  strategicScore: number;
  category: string;
  rationale: string;
  strategicExplanation: string;
  synonyms: { word: string; count: number }[];
  contexts: string[];
  nuances: string[];
  subthemes: ClusterSubtheme[];
  associatedThemes: string[];
}

export interface ClusterAuditReport {
  clusters: AuditedClusterOutput[];
  totalRespondents: number;
  droppedHallucinatedClustersCount: number;
  replacedQuotesCount: number;
}

function normalizeLiteralText(input: string): string {
  return stripAccents(input.toLowerCase())
    .replace(/["'“”‘’«»]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegexLiteral(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countNormalizedTermOccurrences(
  termNorm: string,
  normTokens: string[],
  normSpaceText: string
): number {
  if (!termNorm) return 0;
  if (!/\s/.test(termNorm)) {
    let count = 0;
    for (const tok of normTokens) {
      if (tok === termNorm) count++;
    }
    return count;
  }
  const regex = new RegExp(
    `(?:^|[^a-z0-9])${escapeRegexLiteral(termNorm)}(?=$|[^a-z0-9])`,
    "g"
  );
  let count = 0;
  while (regex.exec(normSpaceText) !== null) {
    count++;
  }
  return count;
}

function extractVerbatimSnippet(text: string, targetWords: string[]): string {
  const cleanText = text.trim();
  if (!cleanText) return "";
  const sentences = cleanText
    .split(/(?<=[.!?;\n])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);

  const chosen =
    sentences.find((s) => sentenceMatchesWords(s, targetWords)) ||
    sentences[0] ||
    cleanText;

  if (chosen.length <= 210) return chosen;
  const sliced = chosen.slice(0, 207);
  const lastSpace = sliced.lastIndexOf(" ");
  const cut = lastSpace > 120 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut}...`;
}

/**
 * Deterministically audits AI-classified clusters against 100% of real survey responses:
 * - Recomputes exact synonym counts, totalCount, unique respondentCount, and respondentPct
 * - Drops hallucinated concepts with 0 real occurrences in the corpus
 * - Verifies each quoted context appears literally in a matching response, replacing paraphrased/invented quotes
 */
export function verifyAndAuditClusters(
  rawClusters: Record<string, unknown>[],
  responses: SurveyResponseRow[]
): ClusterAuditReport {
  const totalRespondents = responses.length;
  if (totalRespondents === 0 || !Array.isArray(rawClusters)) {
    return {
      clusters: [],
      totalRespondents,
      droppedHallucinatedClustersCount: 0,
      replacedQuotesCount: 0,
    };
  }

  const indexedResponses = responses.map((r) => {
    const lower = r.text.toLowerCase();
    const normSpaceText = stripAccents(lower).replace(/\s+/g, " ").trim();
    const normTokens = (normSpaceText.match(TOKEN_MATCH_REGEX) || []).map((t) =>
      stripAccents(t.toLowerCase())
    );
    return {
      id: r.id,
      rawText: r.text,
      normLiteral: normalizeLiteralText(r.text),
      normSpaceText,
      normTokens,
    };
  });

  const audited: AuditedClusterOutput[] = [];
  let droppedHallucinatedClustersCount = 0;
  let replacedQuotesCount = 0;

  for (const raw of rawClusters) {
    const canonical = String(raw.canonical || "").trim();
    if (!canonical) {
      droppedHallucinatedClustersCount++;
      continue;
    }

    const rawSynonyms = Array.isArray(raw.synonyms)
      ? (raw.synonyms as { word?: unknown; count?: unknown }[])
      : [];

    // Deduplicate candidate terms by accent-stripped lowercase form
    const termMap = new Map<string, string>();
    for (const s of rawSynonyms) {
      const displayWord = String(s?.word || "").trim();
      const norm = stripAccents(displayWord.toLowerCase());
      if (norm && !termMap.has(norm)) {
        termMap.set(norm, displayWord);
      }
    }
    const canonicalNorm = stripAccents(canonical.toLowerCase());
    if (canonicalNorm && !termMap.has(canonicalNorm)) {
      termMap.set(canonicalNorm, canonical.toLowerCase());
    }

    const candidateEntries = Array.from(termMap.entries());
    const synonymTotals = new Map<string, number>();
    const matchingResponses: typeof indexedResponses = [];

    for (const resp of indexedResponses) {
      let respMatched = false;
      for (const [normTerm] of candidateEntries) {
        const hits = countNormalizedTermOccurrences(
          normTerm,
          resp.normTokens,
          resp.normSpaceText
        );
        if (hits > 0) {
          respMatched = true;
          synonymTotals.set(
            normTerm,
            (synonymTotals.get(normTerm) || 0) + hits
          );
        }
      }
      if (respMatched) {
        matchingResponses.push(resp);
      }
    }

    // Fallback to morphological stem matching if literal synonym forms missed inflections
    if (matchingResponses.length === 0) {
      const targetWords = candidateEntries.map(([, display]) => display);
      for (const resp of indexedResponses) {
        if (sentenceMatchesWords(resp.rawText, targetWords)) {
          matchingResponses.push(resp);
        }
      }
      if (matchingResponses.length > 0 && canonicalNorm) {
        synonymTotals.set(canonicalNorm, matchingResponses.length);
      }
    }

    if (matchingResponses.length === 0) {
      droppedHallucinatedClustersCount++;
      continue;
    }

    const respondentCount = matchingResponses.length;
    const respondentPct =
      Math.round((respondentCount / totalRespondents) * 1000) / 10;

    const verifiedSynonyms = candidateEntries
      .map(([normTerm, displayWord]) => ({
        word: displayWord,
        count: synonymTotals.get(normTerm) || 0,
      }))
      .filter((s) => s.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const finalSynonyms =
      verifiedSynonyms.length > 0
        ? verifiedSynonyms
        : [{ word: canonical.toLowerCase(), count: respondentCount }];

    const sumOccurrences = finalSynonyms.reduce((acc, s) => acc + s.count, 0);
    const totalCount = Math.max(respondentCount, sumOccurrences);

    // Verify AI-proposed quotes literally exist in matching real responses
    const aiContexts = Array.isArray(raw.contexts)
      ? raw.contexts.map((q) => String(q || "").trim()).filter(Boolean)
      : [];

    const verifiedContexts: string[] = [];
    const seenQuotes = new Set<string>();

    for (const rawQuote of aiContexts) {
      const unquoted = rawQuote
        .replace(/^[“"'«\s]+|[”"'»\s]+$/g, "")
        .replace(/^(?:\.\.\.|…)+|(?:\.\.\.|…)+$/g, "")
        .trim();
      const normCheck = normalizeLiteralText(unquoted);
      if (normCheck.length < 12) {
        replacedQuotesCount++;
        continue;
      }
      const isLiteral = matchingResponses.some((r) =>
        r.normLiteral.includes(normCheck)
      );
      if (isLiteral && !seenQuotes.has(normCheck)) {
        seenQuotes.add(normCheck);
        verifiedContexts.push(unquoted);
      } else if (!isLiteral) {
        replacedQuotesCount++;
      }
      if (verifiedContexts.length >= 3) break;
    }

    if (verifiedContexts.length < 2) {
      const targetWords = [
        canonical,
        ...finalSynonyms.map((s) => s.word),
      ];
      for (const resp of matchingResponses) {
        if (verifiedContexts.length >= 3) break;
        const snippet = extractVerbatimSnippet(resp.rawText, targetWords);
        const normSnip = normalizeLiteralText(
          snippet.replace(/\.\.\.$/, "")
        );
        if (normSnip && !seenQuotes.has(normSnip)) {
          seenQuotes.add(normSnip);
          verifiedContexts.push(snippet);
        }
      }
    }

    const fluidExplanation = String(
      raw.strategicExplanation ||
        raw.rationale ||
        "Conceito identificado nas respostas analisadas."
    );

    audited.push({
      canonical,
      totalCount,
      respondentCount,
      respondentPct,
      strategicScore: Math.min(
        100,
        Math.max(1, Math.round(Number(raw.strategicScore) || 90))
      ),
      category: String(raw.category || "Eixo Emergente"),
      rationale: fluidExplanation,
      strategicExplanation: fluidExplanation,
      synonyms: finalSynonyms,
      contexts: verifiedContexts.slice(0, 3),
      nuances: Array.isArray(raw.nuances)
        ? raw.nuances.map((n) => String(n))
        : [],
      subthemes: Array.isArray(raw.subthemes)
        ? (raw.subthemes as ClusterSubtheme[])
        : [],
      associatedThemes: Array.isArray(raw.associatedThemes)
        ? raw.associatedThemes.map((t) => String(t))
        : [],
    });
  }

  audited.sort(
    (a, b) =>
      b.respondentCount - a.respondentCount || b.totalCount - a.totalCount
  );

  return {
    clusters: audited,
    totalRespondents,
    droppedHallucinatedClustersCount,
    replacedQuotesCount,
  };
}

