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

export function inferCategory(canonical: string): string {
  const norm = stripAccents(canonical.toLowerCase());
  if (
    /ambient|amazon|desmat|garimp|clim|queimad|agroneg|ecolog|sustent|florest|cerrad/.test(
      norm
    )
  ) {
    return "Meio Ambiente & Clima";
  }
  if (
    /polic|milic|seguranc|violenc|direit|human|perifer|racism|letalidad|estado/.test(
      norm
    )
  ) {
    return "Direitos Humanos & Segurança";
  }
  if (
    /corrup|orcament|emend|congress|judiciar|justic|politic|govern|transparenc|democrac|brasili/.test(
      norm
    )
  ) {
    return "Poder, Justiça & Política";
  }
  if (
    /jornalism|investig|reportag|apurac|independ|midi|imprens|font|denunc|format|podcast|video|newsletter|assinat|apoi/.test(
      norm
    )
  ) {
    return "Jornalismo & Formatos";
  }
  if (
    /rede|algoritm|fake|desinform|plataform|tech|digital|extrem/.test(norm)
  ) {
    return "Tecnologia & Desinformação";
  }
  return "Temas Estratégicos";
}

/**
 * Extracts qualitative nuances, internal sub-themes (e.g. Povos Indígenas, Agronegócio, Garimpo,
 * Crime Organizado/Milícias, Letalidade Policial, Orçamento), and cross-associated themes from
 * the reader sentences mentioning a given cluster.
 */
export function extractContextualNuancesForCluster(
  canonical: string,
  category: string,
  matchingSentences: string[],
  _allSentences: string[] = []
): {
  nuances: string[];
  subthemes: ClusterSubtheme[];
  associatedThemes: string[];
  strategicExplanation: string;
} {
  const pool = matchingSentences;
  const combinedNorm = stripAccents(pool.join(" ").toLowerCase());

  const subthemes: ClusterSubtheme[] = [];
  const nuances: string[] = [];
  const associated = new Set<string>();

  const facetRules: {
    pattern: RegExp;
    label: string;
    description: string;
    nuance: string;
    relatedTheme: string;
  }[] = [
    {
      pattern: /indigen|demarcac|aldei|originari|territori/,
      label: "Povos Indígenas & Territórios",
      description:
        "Menções diretas à proteção de terras indígenas, demarcação e violência contra lideranças.",
      nuance:
        "Leitores conectam este tema diretamente à defesa dos povos originários e à invasão de terras demarcadas.",
      relatedTheme: "Demarcação & Povos Originários",
    },
    {
      pattern: /agroneg|agro|latifund|soja|pecuaria|agrotox|ruralist/,
      label: "Pressão do Agronegócio & Bancada Ruralista",
      description:
        "Associação com expansão da fronteira agrícola, lobby político e uso de agrotóxicos.",
      nuance:
        "Forte cobrança para investigar o financiamento e o lobby do agronegócio sobre órgãos de fiscalização ambiental.",
      relatedTheme: "Agronegócio & Lobby Político",
    },
    {
      pattern: /garimp|minerac|mercuri|madeir|desmat|queimad|amazon|cerrad/,
      label: "Garimpo Ilegal, Desmatamento & Biomas",
      description:
        "Foco em cadeias financeiras do crime ambiental na Amazônia e no Cerrado.",
      nuance:
        "Demanda por rastrear quem financia o garimpo ilegal, grilagem e destruição da Amazônia e do Cerrado.",
      relatedTheme: "Crime Ambiental & Amazônia",
    },
    {
      pattern: /milic|crime|faccao|faccoes|trafic|organizado|lavagem/,
      label: "Crime Organizado & Infiltração de Milícias",
      description:
        "Conexão entre grupos paramilitares, controle territorial e infiltração em estruturas de Estado.",
      nuance:
        "Preocupação com a simbiose entre milícias, crime organizado e agentes públicos/políticos locais.",
      relatedTheme: "Milícias & Controle Territorial",
    },
    {
      pattern: /polic|letalidad|chacin|perifer|abordag|camera|abuso|violenc/,
      label: "Letalidade Policial & Direitos nas Periferias",
      description:
        "Denúncias de operações letais, ausência de câmeras corporais e impunidade em favelas.",
      nuance:
        "Ênfase no impacto humano nas periferias, omissão do Ministério Público e controle externo das polícias.",
      relatedTheme: "Violência de Estado & Periferia",
    },
    {
      pattern: /orcament|emend|pix|congress|deputad|senad|lobby|corrup|verba/,
      label: "Orçamento Secreto, Emendas & Congresso",
      description:
        "Rastreamento de verbas públicas, emendas parlamentares sem transparência e desvios.",
      nuance:
        "Leitores pedem jornalismo de dados focado no destino das emendas parlamentares e captura do orçamento público.",
      relatedTheme: "Transparência & Orçamento Público",
    },
    {
      pattern: /algoritm|rede|fake|desinform|big tech|plataform|extrem|odio/,
      label: "Plataformas Digitais, Algoritmos & Extrema-Direita",
      description:
        "Monetização da desinformação, radicalização algorítmica e financiamento de redes de ódio.",
      nuance:
        "Cobrança por investigar o ecossistema financeiro por trás de campanhas de desinformação e ataques coordenados.",
      relatedTheme: "Big Techs & Desinformação",
    },
    {
      pattern: /podcast|video|documentar|newsletter|audio|curt|redes|formato/,
      label: "Formatos Multimídia & Distribuição Editorial",
      description:
        "Preferências sobre profundidade das reportagens versus formatos em vídeo, áudio e sínteses.",
      nuance:
        "Equilíbrio entre manter furos investigativos densos e criar formatos acessíveis para furar a bolha.",
      relatedTheme: "Formatos & Alcance Editorial",
    },
  ];

  for (const rule of facetRules) {
    const matches = pool.filter((s) =>
      rule.pattern.test(stripAccents(s.toLowerCase()))
    );
    if (matches.length > 0 || rule.pattern.test( combinedNorm )) {
      const count = Math.max(1, matches.length);
      subthemes.push({
        label: rule.label,
        weightLabel: `${count} ${count === 1 ? "menção direta" : "menções diretas"}`,
        description: rule.description,
      });
      nuances.push(rule.nuance);
      associated.add(rule.relatedTheme);
    }
  }

  if (subthemes.length === 0) {
    subthemes.push({
      label: `Foco Central em ${canonical}`,
      weightLabel: `${Math.max(1, matchingSentences.length)} trechos`,
      description: `Recorrência direta dentro do eixo "${category}" nas respostas abertas dos leitores.`,
    });
    nuances.push(
      `Termo acionado pelos leitores como prioridade editorial dentro do eixo ${category}.`
    );
    return {
      nuances,
      subthemes,
      associatedThemes: [],
      strategicExplanation:
        matchingSentences.length > 0
          ? `Nas respostas da pesquisa, o conceito "${canonical}" (eixo ${category}) aparece diretamente nas falas dos leitores sem subtemas pré-mapeados localmente; clique em "Aprofundar explicação com IA" para mapear nuances específicas.`
          : `O conceito "${canonical}" (eixo ${category}) foi contabilizado na pré-contagem sem frases completas correspondentes no filtro local. Execute os agentes de IA para análise contextual aprofundada.`,
    };
  }

  return {
    nuances: nuances.slice(0, 4),
    subthemes: subthemes.slice(0, 4),
    associatedThemes: Array.from(associated).slice(0, 4),
    strategicExplanation: [
      `Nas respostas da pesquisa, o conceito "${canonical}" (eixo ${category}) aparece associado a ${subthemes
        .map((s) => s.label.toLowerCase())
        .join(", ")}.`,
      ...nuances.slice(0, 2),
    ].join(" "),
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

    let recommendation =
      "Priorizar pautas investigativas que conectem as denúncias pontuais aos financiadores e estruturas de poder.";
    if (axisTitle.includes("Ambiente")) {
      recommendation =
        "Cruzar dados de desmatamento e garimpo com invasão de terras indígenas e financiamento do agronegócio.";
    } else if (axisTitle.includes("Direitos") || axisTitle.includes("Segurança")) {
      recommendation =
        "Investigar a relação entre letalidade policial nas periferias, expansão de milícias e omissão de órgãos de controle.";
    } else if (axisTitle.includes("Poder") || axisTitle.includes("Política")) {
      recommendation =
        "Rastrear a execução de emendas parlamentares, lobby no Congresso e decisões do sistema de Justiça.";
    } else if (axisTitle.includes("Jornalismo") || axisTitle.includes("Formatos")) {
      recommendation =
        "Combinar grandes reportagens investigativas em texto com versões em vídeo curto, podcast e newsletters explicativas.";
    }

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
    const topVariantStrings = sortedVariants.slice(0, 4).map((v) => v.word);
    for (const s of sentences) {
      const sLower = s.toLowerCase();
      if (topVariantStrings.some((v) => sLower.includes(v))) {
        matchingSentences.push(s);
      }
    }

    const contexts = matchingSentences
      .slice(0, 3)
      .map((s) => (s.length > 210 ? s.slice(0, 207) + "..." : s));

    const extracted = extractContextualNuancesForCluster(
      canonical,
      category,
      matchingSentences,
      sentences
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
} {
  const normalized = rawContent
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();
  if (!normalized) {
    return { responsesText: "", importedRowCount: 0, responses: [] };
  }

  const isCsvFile = fileName.toLowerCase().endsWith(".csv");
  const singleColRecords = parseRfc4180Records(normalized, null);

  if (singleColRecords.length < 2) {
    const fallbackResponses = normalized
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    return {
      responsesText: normalized,
      importedRowCount: fallbackResponses.length,
      responses: fallbackResponses,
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
        return {
          detectedQuestion: fullFirstLineQuestion,
          responsesText: singleColResponses.join("\n\n"),
          importedRowCount: singleColResponses.length,
          responses: singleColResponses,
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

    const candidateHeader = (headerCells[bestColIndex] || "").trim();
    const extractedResponses = dataRows
      .map((row) => (row[bestColIndex] || "").trim())
      .filter((cell) => cell.length > 1);

    if (candidateHeader && extractedResponses.length > 0) {
      return {
        detectedQuestion: candidateHeader,
        responsesText: extractedResponses.join("\n\n"),
        importedRowCount: extractedResponses.length,
        responses: extractedResponses,
      };
    }
  }

  const plainLines = singleColRecords
    .map((r) => (r[0] || "").trim())
    .filter(Boolean);
  return {
    responsesText: plainLines.join("\n\n") || normalized,
    importedRowCount: plainLines.length,
    responses: plainLines,
  };
}

