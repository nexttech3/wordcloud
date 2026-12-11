import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AnalysisConfig,
  ClusterSubtheme,
  computeCorpusStats,
  InteractionStepTrace,
  mergeTwoClusters,
  sentenceMatchesWords,
  UploadedCsvFile,
  WordCluster,
} from "./utils/portugueseNlp";
import { CloudDesignConfig } from "./utils/cloudLayout";
import { DEFAULT_INTERCEPT_SYSTEM_PROMPT } from "./utils/sampleCorpora";
import { CorpusInputPanel } from "./components/CorpusInputPanel";
import { DesignStudioBar } from "./components/DesignStudioBar";
import { WordCloudCanvas } from "./components/WordCloudCanvas";
import { SynonymClusterInspector } from "./components/SynonymClusterInspector";
import { AuthGateScreen, AuthenticatedUser } from "./components/AuthGateScreen";
import { AdminModuleModal } from "./components/AdminModuleModal";
import {
  ActiveSavedAnalysisMeta,
  SaveAnalysisModal,
} from "./components/SaveAnalysisModal";
import { AnalysisLibraryView } from "./components/AnalysisLibraryView";
import { SavedAnalysisViewer } from "./components/SavedAnalysisViewer";
import {
  SavedAnalysisRecord,
  SavedAnalysisSummary,
} from "./utils/analysisExport";
import {
  AlertCircle,
  AlertTriangle,
  BookmarkCheck,
  BookOpen,
  BrainCircuit,
  LayoutDashboard,
  LogOut,
  Shield,
} from "lucide-react";

type WorkspaceView = "studio" | "library" | "viewer";

function syncAnaliseQueryParam(analiseId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (analiseId) {
      url.searchParams.set("analise", analiseId);
    } else {
      url.searchParams.delete("analise");
    }
    window.history.replaceState({}, "", url.toString());
  } catch {
    // Ignore history API errors
  }
}

interface AiAnalysisState {
  clusters: WordCluster[];
  analyticalReport: string;
  executiveSummary: string;
  step1Reflection: string | null;
  interactionTraces: InteractionStepTrace[];
  baseInteractionId: string | null;
  sourceMode: "interactions-2step" | "antigravity-sandbox";
  totalWordsRaw: number;
  totalConnectorsRemoved: number;
  totalRespondents?: number;
  sourceLabel: string;
  truncatedForQualitative?: boolean;
}

export default function App() {
  // Authentication state: session cookie is HttpOnly; optional Bearer token held in React memory only
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(
    null
  );
  const [authStatusLoaded, setAuthStatusLoaded] = useState<boolean>(false);
  const [requiresInitialSetup, setRequiresInitialSetup] =
    useState<boolean>(true);
  const [defaultAdminEmailHint, setDefaultAdminEmailHint] = useState<string>(
    "pedro.resende@tibinvestiga.com.br"
  );
  const [isAdminModalOpen, setIsAdminModalOpen] = useState<boolean>(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState<boolean>(false);

  // Shared Library & Dedicated Viewer State
  const [activeView, setActiveView] = useState<WorkspaceView>("studio");
  const [savedSummaries, setSavedSummaries] = useState<SavedAnalysisSummary[]>(
    []
  );
  const [storageBackend, setStorageBackend] = useState<"firestore" | "sqlite">(
    "sqlite"
  );
  const [isLoadingLibrary, setIsLoadingLibrary] = useState<boolean>(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [viewingAnalysis, setViewingAnalysis] =
    useState<SavedAnalysisRecord | null>(null);
  const [openingAnalysisId, setOpeningAnalysisId] = useState<string | null>(
    null
  );
  const [activeSavedMeta, setActiveSavedMeta] =
    useState<ActiveSavedAnalysisMeta | null>(null);
  const initialDeepLinkHandledRef = useRef<boolean>(false);

  useEffect(() => {
    let mounted = true;
    fetch("/api/auth/status", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((statusData) => {
        if (!mounted || !statusData) return;
        setRequiresInitialSetup(Boolean(statusData.requiresSetup));
        if (statusData.defaultAdminEmailHint) {
          setDefaultAdminEmailHint(statusData.defaultAdminEmailHint);
        }
        if (statusData.user) {
          setCurrentUser(statusData.user as AuthenticatedUser);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setAuthStatusLoaded(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: authToken
          ? {
              Authorization: `Bearer ${authToken}`,
            }
          : undefined,
      });
    } catch {
      // Ignore network error on logout
    }
    setAuthToken(null);
    setCurrentUser(null);
    setRequiresInitialSetup(false);
    setIsAdminModalOpen(false);
    setIsSaveModalOpen(false);
    setViewingAnalysis(null);
    setSavedSummaries([]);
    setActiveSavedMeta(null);
    setActiveView("studio");
    initialDeepLinkHandledRef.current = false;
    syncAnaliseQueryParam(null);
  };

  const [corpusText, setCorpusText] = useState<string>("");
  const [uploadedCsv, setUploadedCsv] = useState<UploadedCsvFile | null>(null);

  const [analysisConfig, setAnalysisConfig] = useState<AnalysisConfig>({
    systemPrompt: DEFAULT_INTERCEPT_SYSTEM_PROMPT,
    surveyQuestion: "",
    executionMode: "antigravity-sandbox",
    minWordLength: 3,
    minFrequency: 1,
    maxClusters: 28,
    customStopwords: [],
  });

  const [designConfig, setDesignConfig] = useState<CloudDesignConfig>({
    paletteId: "editorial-indigo",
    colorByCategory: true,
    fontPreset: "display-sans",
    layoutGeometry: "archimedean",
    orientation: "horizontal",
    scaling: "sqrt",
    weightMetric: "respondents",
    padding: 6,
    showSynonymBadgeCount: true,
    minFontSize: 15,
    maxFontSize: 44,
  });

  // Active text for raw factual stats (from uploaded CSV rows or manual paste)
  const effectiveTextForAnalysis = useMemo(
    () =>
      uploadedCsv ? uploadedCsv.extractedResponsesText : corpusText,
    [uploadedCsv, corpusText]
  );

  // Strictly factual counters (words, connectors removed, respondent rows) — zero fake themes or reports
  const corpusStats = useMemo(
    () =>
      computeCorpusStats(
        uploadedCsv ? uploadedCsv.responses : corpusText,
        analysisConfig.customStopwords,
        analysisConfig.minWordLength
      ),
    [
      uploadedCsv,
      corpusText,
      analysisConfig.customStopwords,
      analysisConfig.minWordLength,
    ]
  );

  const [aiAnalysisState, setAiAnalysisState] =
    useState<AiAnalysisState | null>(null);
  const [liveTraces, setLiveTraces] = useState<InteractionStepTrace[]>([]);

  const activeClusters = useMemo(
    () => aiAnalysisState?.clusters ?? [],
    [aiAnalysisState]
  );

  const analyticalReport = aiAnalysisState?.analyticalReport ?? "";

  const executiveSummary =
    aiAnalysisState?.executiveSummary ??
    (uploadedCsv
      ? `Arquivo CSV "${uploadedCsv.fileName}" (${uploadedCsv.rowCount.toLocaleString("pt-BR")} respostas) carregado com a pergunta do cabeçalho. Clique em "Analisar CSV com Agentes" para que os 2 agentes Antigravity e o classificador analisem o conteúdo.`
      : corpusText.trim()
        ? `${corpusStats.totalRespondents.toLocaleString("pt-BR")} respostas prontas (${corpusStats.totalWordsRaw.toLocaleString("pt-BR")} palavras). Clique em "Executar Agentes Antigravity" para analisar e classificar os conceitos em tempo real.`
        : "Envie um arquivo .CSV (1ª linha = pergunta geradora, demais linhas = respostas) ou cole respostas ao lado para que os agentes Antigravity analisem e classifiquem os temas ao vivo.");

  const step1Reflection = aiAnalysisState?.step1Reflection ?? null;
  const sourceMode = aiAnalysisState?.sourceMode ?? "antigravity-sandbox";
  const displayTotalWordsRaw =
    aiAnalysisState?.totalWordsRaw ?? corpusStats.totalWordsRaw;
  const displayTotalConnectorsRemoved =
    aiAnalysisState?.totalConnectorsRemoved ??
    corpusStats.totalConnectorsRemoved;
  const displayTotalRespondents =
    aiAnalysisState?.totalRespondents ?? corpusStats.totalRespondents;
  const displaySourceLabel =
    aiAnalysisState?.sourceLabel ??
    (uploadedCsv ? uploadedCsv.fileName : "Pesquisa Aberta");

  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(
    null
  );
  const [isLoadingAi, setIsLoadingAi] = useState<boolean>(false);
  const [analysisStartedAt, setAnalysisStartedAt] = useState<number | null>(
    null
  );
  const [lastHeartbeatAt, setLastHeartbeatAt] = useState<number | null>(null);
  const [isDeepDivingCluster, setIsDeepDivingCluster] =
    useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showErrorLogs, setShowErrorLogs] = useState<boolean>(false);

  const interactionTraces = isLoadingAi
    ? liveTraces
    : aiAnalysisState?.interactionTraces ?? [];

  const handleChangeCorpusText = (newText: string) => {
    setCorpusText(newText);
    setAiAnalysisState(null);
    setActiveSavedMeta(null);
    setSelectedClusterId(null);
    setAiError(null);
  };

  const handleChangeUploadedCsv = (csv: UploadedCsvFile | null) => {
    setUploadedCsv(csv);
    setAiAnalysisState(null);
    setActiveSavedMeta(null);
    setSelectedClusterId(null);
    setAiError(null);
  };

  const handleChangeConfig = (nextConfig: AnalysisConfig) => {
    setAnalysisConfig(nextConfig);
  };

  const handleMergeClusters = (targetId: string, sourceId: string) => {
    setAiAnalysisState((prev) =>
      prev
        ? {
            ...prev,
            clusters: mergeTwoClusters(prev.clusters, targetId, sourceId),
          }
        : prev
    );
  };

  const handleRemoveAsConnector = (cluster: WordCluster) => {
    const allWords = cluster.synonyms.map((s) => s.word.toLowerCase());
    setAnalysisConfig((prev) => ({
      ...prev,
      customStopwords: Array.from(
        new Set([...prev.customStopwords, ...allWords])
      ),
    }));
    if (aiAnalysisState) {
      setAiAnalysisState((prev) => {
        if (!prev) return prev;
        const remaining = prev.clusters.filter((c) => c.id !== cluster.id);
        return {
          ...prev,
          clusters: remaining,
        };
      });
      if (selectedClusterId === cluster.id) {
        const next = aiAnalysisState.clusters.find((c) => c.id !== cluster.id);
        setSelectedClusterId(next?.id || null);
      }
    }
  };

  const handleRenameCanonical = (clusterId: string, newName: string) => {
    setAiAnalysisState((prev) =>
      prev
        ? {
            ...prev,
            clusters: prev.clusters.map((c) =>
              c.id === clusterId ? { ...c, canonical: newName } : c
            ),
          }
        : prev
    );
  };

  const handleDeepDiveCluster = async (
    cluster: WordCluster,
    customFocusQuestion?: string
  ) => {
    setIsDeepDivingCluster(true);
    setAiError(null);
    try {
      const sentences = effectiveTextForAnalysis
        .split(/(?<=[.!?;\n])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 15);
      const variantWords = cluster.synonyms.map((s) => s.word.toLowerCase());
      const targetWords = [cluster.canonical, ...variantWords];
      const matchingResponses = sentences.filter((s) =>
        sentenceMatchesWords(s, targetWords)
      );

      const response = await fetch("/api/inspect-cluster-nuances", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          canonical: cluster.canonical,
          category: cluster.category,
          synonyms: cluster.synonyms,
          matchingResponses:
            matchingResponses.length > 0
              ? matchingResponses
              : cluster.contexts,
          surveyQuestion: analysisConfig.surveyQuestion,
          systemPrompt: analysisConfig.systemPrompt,
          customFocusQuestion,
          previousInteractionId: aiAnalysisState?.baseInteractionId || undefined,
          sourceMode: aiAnalysisState?.sourceMode,
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(
          data.error || "Falha ao aprofundar explicação deste termo."
        );
      }

      setAiAnalysisState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          clusters: prev.clusters.map((c) => {
            if (c.id !== cluster.id) return c;
            const updatedExplanation =
              data.deepDiveSummary || c.strategicExplanation;
            return {
              ...c,
              strategicExplanation: updatedExplanation,
              rationale: updatedExplanation,
              nuances:
                Array.isArray(data.nuances) && data.nuances.length > 0
                  ? data.nuances
                  : c.nuances,
              subthemes:
                Array.isArray(data.subthemes) && data.subthemes.length > 0
                  ? data.subthemes
                  : c.subthemes,
              associatedThemes:
                Array.isArray(data.associatedThemes) &&
                data.associatedThemes.length > 0
                  ? data.associatedThemes
                  : c.associatedThemes,
            };
          }),
        };
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro ao aprofundar explicação do termo selecionado.";
      setAiError(msg);
    } finally {
      setIsDeepDivingCluster(false);
    }
  };

  const handleRunDeepAiAnalysis = async () => {
    if (!effectiveTextForAnalysis.trim()) return;
    const startedNow = Date.now();
    setIsLoadingAi(true);
    setAnalysisStartedAt(startedNow);
    setLastHeartbeatAt(startedNow);
    setAiError(null);
    setShowErrorLogs(false);
    setLiveTraces([]);

    const collectedTraces: InteractionStepTrace[] = [];

    try {
      const response = await fetch("/api/analyze-corpus", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          rawCorpusText: effectiveTextForAnalysis,
          rawCsvContent: uploadedCsv?.rawCsvContent || undefined,
          csvFileName: uploadedCsv?.fileName || undefined,
          systemPrompt: analysisConfig.systemPrompt,
          surveyQuestion: analysisConfig.surveyQuestion,
          executionMode: analysisConfig.executionMode,
          customStopwords: analysisConfig.customStopwords,
          maxTerms: analysisConfig.maxClusters,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        let parsedMsg = "";
        try {
          parsedMsg = (JSON.parse(errBody) as { error?: string }).error || "";
        } catch {
          parsedMsg = errBody.slice(0, 220);
        }
        if (response.status === 401) {
          setAuthToken(null);
          setCurrentUser(null);
        }
        throw new Error(
          parsedMsg || `Erro HTTP ${response.status} ao iniciar a análise.`
        );
      }

      if (!response.body) {
        throw new Error("Stream de resposta não disponível no navegador.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let receivedFinalResult = false;

      const applyFinalData = (data: {
        error?: string;
        executiveSummary?: string;
        analyticalReport?: string;
        step1Reflection?: string;
        sessionInteractionId?: string;
        quantInteractionId?: string;
        lastInteractionId?: string;
        totalRespondents?: number;
        truncatedForQualitative?: boolean;
        sourceMode?: "interactions-2step" | "antigravity-sandbox";
        clusters?: {
          canonical: string;
          totalCount: number;
          respondentCount?: number;
          respondentPct?: number;
          strategicScore: number;
          category: string;
          rationale?: string;
          strategicExplanation?: string;
          contexts?: string[];
          nuances?: string[];
          subthemes?: ClusterSubtheme[];
          associatedThemes?: string[];
          synonyms: { word: string; count: number }[];
        }[];
      }) => {
        if (data.error) {
          throw new Error(data.error);
        }
        if (!Array.isArray(data.clusters) || data.clusters.length === 0) {
          throw new Error(
            "O servidor concluiu a análise, mas nenhum conceito válido foi retornado para a nuvem."
          );
        }
        {
          const sentences = effectiveTextForAnalysis
            .split(/(?<=[.!?;\n])\s+/)
            .map((s) => s.trim())
            .filter((s) => s.length > 15);

          const totalResp =
            typeof data.totalRespondents === "number" &&
            data.totalRespondents > 0
              ? data.totalRespondents
              : corpusStats.totalRespondents;

          const mappedClusters: WordCluster[] = data.clusters.map(
            (item, idx: number) => {
              const aiContexts = Array.isArray(item.contexts)
                ? item.contexts
                    .map((q) => String(q || "").trim())
                    .filter(Boolean)
                    .slice(0, 3)
                : [];

              let contexts = aiContexts;
              if (contexts.length === 0) {
                const topWords = (item.synonyms || [])
                  .slice(0, 6)
                  .map((s) => s.word.toLowerCase());
                contexts = sentences
                  .filter((s) =>
                    sentenceMatchesWords(s, [item.canonical, ...topWords])
                  )
                  .slice(0, 3)
                  .map((s) => (s.length > 210 ? s.slice(0, 207) + "..." : s));
              }

              const fluidText =
                item.strategicExplanation ||
                item.rationale ||
                "Conceito classificado pelos agentes a partir das respostas analisadas.";

              const respondentCount =
                typeof item.respondentCount === "number" &&
                Number.isFinite(item.respondentCount)
                  ? Math.max(0, Math.round(item.respondentCount))
                  : undefined;

              const respondentPct =
                typeof item.respondentPct === "number" &&
                Number.isFinite(item.respondentPct)
                  ? Math.round(item.respondentPct * 10) / 10
                  : respondentCount !== undefined &&
                      totalResp &&
                      totalResp > 0
                    ? Math.round((respondentCount / totalResp) * 1000) / 10
                    : undefined;

              return {
                id: `ai-cluster-${idx}-${item.canonical}`,
                canonical: item.canonical,
                totalCount: item.totalCount,
                ...(respondentCount !== undefined ? { respondentCount } : {}),
                ...(respondentPct !== undefined ? { respondentPct } : {}),
                strategicScore: item.strategicScore || 90,
                category: item.category || "Eixo Emergente",
                rationale: fluidText,
                strategicExplanation: fluidText,
                synonyms: item.synonyms || [
                  { word: item.canonical.toLowerCase(), count: item.totalCount },
                ],
                contexts,
                nuances: Array.isArray(item.nuances) ? item.nuances : [],
                subthemes: Array.isArray(item.subthemes) ? item.subthemes : [],
                associatedThemes: Array.isArray(item.associatedThemes)
                  ? item.associatedThemes
                  : [],
              };
            }
          );

          mappedClusters.sort((a, b) => b.totalCount - a.totalCount);

          setAiAnalysisState({
            clusters: mappedClusters,
            analyticalReport:
              data.analyticalReport ||
              data.step1Reflection ||
              "Relatório qualitativo concluído.",
            executiveSummary:
              data.executiveSummary ||
              "Análise qualitativa e classificação concluídas.",
            step1Reflection: data.step1Reflection || null,
            interactionTraces: [...collectedTraces],
            baseInteractionId:
              data.sessionInteractionId ||
              data.lastInteractionId ||
              data.quantInteractionId ||
              null,
            sourceMode: data.sourceMode || "antigravity-sandbox",
            totalWordsRaw: corpusStats.totalWordsRaw,
            totalConnectorsRemoved: corpusStats.totalConnectorsRemoved,
            totalRespondents: totalResp,
            sourceLabel: uploadedCsv
              ? uploadedCsv.fileName
              : "Pesquisa Aberta",
            truncatedForQualitative: Boolean(data.truncatedForQualitative),
          });
          setActiveSavedMeta(null);
          setSelectedClusterId(mappedClusters[0]?.id || null);
          receivedFinalResult = true;
        }
      };

      const processNdjsonLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;

        let event: {
          type?: string;
          trace?: InteractionStepTrace;
          error?: string;
          data?: Parameters<typeof applyFinalData>[0];
        } | null = null;
        try {
          event = JSON.parse(line);
        } catch {
          return;
        }
        if (!event) return;

        if (event.type === "heartbeat") {
          setLastHeartbeatAt(Date.now());
        } else if (event.type === "trace" && event.trace) {
          const stampedTrace: InteractionStepTrace = {
            ...event.trace,
            timestamp: Date.now(),
          };
          setLastHeartbeatAt(Date.now());
          collectedTraces.push(stampedTrace);
          setLiveTraces((prev) => [...prev, stampedTrace]);
        } else if (event.type === "error") {
          throw new Error(
            event.error || "Erro durante o processamento nos agentes."
          );
        } else if (event.type === "result" && event.data) {
          applyFinalData(event.data);
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIdx = buffer.indexOf("\n");
        while (newlineIdx !== -1) {
          const line = buffer.slice(0, newlineIdx);
          buffer = buffer.slice(newlineIdx + 1);
          newlineIdx = buffer.indexOf("\n");
          processNdjsonLine(line);
        }
      }

      if (buffer.trim() && !receivedFinalResult) {
        processNdjsonLine(buffer);
      }

      if (!receivedFinalResult) {
        throw new Error(
          "A conexão com o servidor foi encerrada antes de receber o resultado final (possível timeout de 5 min do Cloud Run ou interrupção de rede). Confira o log da execução abaixo e configure o Request Timeout no Cloud Run para 900s (--timeout=900)."
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro de comunicação com o servidor dos agentes.";
      setAiError(msg);
    } finally {
      setIsLoadingAi(false);
      setAnalysisStartedAt(null);
      setLastHeartbeatAt(null);
    }
  };

  const fetchSavedSummaries = useCallback(async () => {
    if (!currentUser) return;
    setIsLoadingLibrary(true);
    setLibraryError(null);
    try {
      const res = await fetch("/api/saved-analyses", {
        credentials: "same-origin",
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) {
        throw new Error(
          (data as { error?: string }).error ||
            "Não foi possível carregar a Biblioteca de Análises."
        );
      }
      setSavedSummaries(
        Array.isArray(data.analyses)
          ? (data.analyses as SavedAnalysisSummary[])
          : []
      );
      if (
        data.storageBackend === "firestore" ||
        data.storageBackend === "sqlite"
      ) {
        setStorageBackend(data.storageBackend);
      }
    } catch (err: unknown) {
      setLibraryError(
        err instanceof Error
          ? err.message
          : "Erro ao carregar a Biblioteca de Análises."
      );
    } finally {
      setIsLoadingLibrary(false);
    }
  }, [currentUser, authToken]);

  const handleLoadSavedIntoStudio = useCallback(
    (saved: SavedAnalysisRecord) => {
      setAnalysisConfig((prev) => ({
        ...prev,
        surveyQuestion: saved.surveyQuestion || prev.surveyQuestion,
      }));
      if (saved.designConfig) {
        setDesignConfig((prev) => ({
          ...prev,
          ...saved.designConfig,
        }));
      }
      setAiAnalysisState({
        clusters: saved.clusters,
        analyticalReport: saved.analyticalReport,
        executiveSummary: saved.executiveSummary,
        step1Reflection: saved.step1Reflection ?? null,
        interactionTraces: [],
        baseInteractionId: null,
        sourceMode: saved.sourceMode || "antigravity-sandbox",
        totalWordsRaw: saved.totalWordsRaw,
        totalConnectorsRemoved: saved.totalConnectorsRemoved,
        totalRespondents: saved.totalRespondents,
        sourceLabel: saved.sourceLabel || saved.title,
      });
      setActiveSavedMeta({
        id: saved.id,
        title: saved.title,
        visibility: saved.visibility,
        tags: saved.tags || [],
        authorId: saved.authorId,
      });
      setSelectedClusterId(saved.clusters[0]?.id || null);
      setActiveView("studio");
      syncAnaliseQueryParam(null);
    },
    []
  );

  const openSavedAnalysisById = useCallback(
    async (id: string, target: "viewer" | "studio") => {
      if (!currentUser) return;
      setOpeningAnalysisId(id);
      setLibraryError(null);
      try {
        const res = await fetch(
          `/api/saved-analyses/${encodeURIComponent(id)}`,
          {
            credentials: "same-origin",
            headers: authToken
              ? { Authorization: `Bearer ${authToken}` }
              : undefined,
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.error || !data.analysis) {
          throw new Error(
            (data as { error?: string }).error ||
              "Análise não encontrada ou sem permissão de acesso."
          );
        }
        const full = data.analysis as SavedAnalysisRecord;
        if (target === "viewer") {
          setViewingAnalysis(full);
          setActiveView("viewer");
          syncAnaliseQueryParam(full.id);
        } else {
          handleLoadSavedIntoStudio(full);
        }
      } catch (err: unknown) {
        setLibraryError(
          err instanceof Error
            ? err.message
            : "Não foi possível abrir a análise."
        );
        setActiveView("library");
        syncAnaliseQueryParam(null);
      } finally {
        setOpeningAnalysisId(null);
      }
    },
    [currentUser, authToken, handleLoadSavedIntoStudio]
  );

  const handleDeleteSavedAnalysis = useCallback(
    async (id: string) => {
      setLibraryError(null);
      const res = await fetch(
        `/api/saved-analyses/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          credentials: "same-origin",
          headers: authToken
            ? { Authorization: `Bearer ${authToken}` }
            : undefined,
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 404) {
        const msg =
          (data as { error?: string }).error ||
          "Sem permissão para excluir esta análise.";
        setLibraryError(msg);
        throw new Error(msg);
      }
      if (viewingAnalysis?.id === id) {
        setViewingAnalysis(null);
        setActiveView("library");
        syncAnaliseQueryParam(null);
      }
      if (activeSavedMeta?.id === id) {
        setActiveSavedMeta(null);
      }
      await fetchSavedSummaries();
    },
    [authToken, viewingAnalysis?.id, activeSavedMeta?.id, fetchSavedSummaries]
  );

  useEffect(() => {
    if (!currentUser) return;
    fetchSavedSummaries();
    if (!initialDeepLinkHandledRef.current && typeof window !== "undefined") {
      initialDeepLinkHandledRef.current = true;
      const requestedId = new URLSearchParams(window.location.search).get(
        "analise"
      );
      if (requestedId && requestedId.trim()) {
        openSavedAnalysisById(requestedId.trim(), "viewer");
      }
    }
  }, [currentUser?.id, fetchSavedSummaries, openSavedAnalysisById]);

  const totalMergedSynonymsCount = useMemo(
    () =>
      activeClusters.reduce(
        (acc, c) => acc + Math.max(0, c.synonyms.length - 1),
        0
      ),
    [activeClusters]
  );

  if (!authStatusLoaded) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-xs text-slate-500">
        Verificando controle de acesso...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthGateScreen
        requiresSetup={requiresInitialSetup}
        defaultAdminEmailHint={defaultAdminEmailHint}
        onAuthenticated={(token, user) => {
          setAuthToken(token);
          setCurrentUser(user);
          setRequiresInitialSetup(false);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Clean Minimal Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-6 py-3.5 bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display">
              LéxicoNuvem
            </span>
            <span className="hidden xl:inline text-xs text-slate-400">
              · Inteligência em Questões Abertas
            </span>
          </div>

          <nav
            aria-label="Navegação principal"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
          >
            <button
              type="button"
              onClick={() => {
                setActiveView("studio");
                syncAnaliseQueryParam(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeView === "studio"
                  ? "bg-white text-indigo-700 shadow-xs font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Estúdio
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView("library");
                syncAnaliseQueryParam(null);
                fetchSavedSummaries();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeView === "library" || activeView === "viewer"
                  ? "bg-white text-indigo-700 shadow-xs font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Biblioteca
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono-tabular bg-indigo-100 text-indigo-800">
                {savedSummaries.length}
              </span>
            </button>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <span className="hidden lg:inline-block text-xs text-slate-500 font-mono-tabular">
            {currentUser.email}
          </span>

          {activeView === "studio" && (
            <button
              type="button"
              onClick={() => setIsSaveModalOpen(true)}
              disabled={!aiAnalysisState || activeClusters.length === 0}
              title={
                !aiAnalysisState || activeClusters.length === 0
                  ? "Execute uma análise antes de salvar na Biblioteca"
                  : "Salvar ou exportar esta análise"
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <BookmarkCheck className="w-3.5 h-3.5 text-indigo-600" />
              {activeSavedMeta ? "Atualizar / Salvar" : "Salvar na Biblioteca"}
            </button>
          )}

          {currentUser.role === "admin" && (
            <button
              type="button"
              onClick={() => setIsAdminModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Shield className="w-3.5 h-3.5 text-indigo-600" />
              Módulo Admin
            </button>
          )}

          {activeView === "studio" && (
            <button
              type="button"
              onClick={handleRunDeepAiAnalysis}
              disabled={isLoadingAi || !effectiveTextForAnalysis.trim()}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {isLoadingAi
                ? "Executando Agentes..."
                : uploadedCsv
                  ? `Analisar CSV (${uploadedCsv.fileName})`
                  : "Executar Análise com Agentes"}
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            title="Encerrar sessão"
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </header>

      <SaveAnalysisModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        authToken={authToken}
        currentUser={currentUser}
        activeSavedMeta={activeSavedMeta}
        currentAnalysis={{
          surveyQuestion: analysisConfig.surveyQuestion,
          executiveSummary,
          analyticalReport,
          sourceLabel: displaySourceLabel,
          totalWordsRaw: displayTotalWordsRaw,
          totalConnectorsRemoved: displayTotalConnectorsRemoved,
          totalRespondents: displayTotalRespondents,
          clusters: activeClusters,
          designConfig,
          step1Reflection,
          sourceMode,
        }}
        onSavedSuccess={(saved) => {
          setActiveSavedMeta({
            id: saved.id,
            title: saved.title,
            visibility: saved.visibility,
            tags: saved.tags || [],
            authorId: saved.authorId,
          });
          fetchSavedSummaries();
        }}
        onGoToLibrary={() => {
          setActiveView("library");
          syncAnaliseQueryParam(null);
          fetchSavedSummaries();
        }}
        onViewSavedAnalysis={(saved) => {
          setViewingAnalysis(saved);
          setActiveView("viewer");
          syncAnaliseQueryParam(saved.id);
        }}
      />

      {currentUser.role === "admin" && (
        <AdminModuleModal
          isOpen={isAdminModalOpen}
          onClose={() => setIsAdminModalOpen(false)}
          authToken={authToken}
          currentUser={currentUser}
        />
      )}

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6 space-y-6">
        {activeView === "library" ? (
          <AnalysisLibraryView
            summaries={savedSummaries}
            isLoading={isLoadingLibrary}
            errorMsg={libraryError}
            storageBackend={storageBackend}
            currentUser={currentUser}
            openingAnalysisId={openingAnalysisId}
            onRefresh={fetchSavedSummaries}
            onNewAnalysis={() => {
              setActiveSavedMeta(null);
              setActiveView("studio");
              syncAnaliseQueryParam(null);
            }}
            onViewAnalysis={(id) => openSavedAnalysisById(id, "viewer")}
            onEditAnalysis={(id) => openSavedAnalysisById(id, "studio")}
            onDeleteAnalysis={handleDeleteSavedAnalysis}
          />
        ) : activeView === "viewer" && viewingAnalysis ? (
          <SavedAnalysisViewer
            key={viewingAnalysis.id}
            analysis={viewingAnalysis}
            currentUser={currentUser}
            onBackToLibrary={() => {
              setActiveView("library");
              syncAnaliseQueryParam(null);
              fetchSavedSummaries();
            }}
            onOpenInStudio={handleLoadSavedIntoStudio}
            onDeleteAnalysis={handleDeleteSavedAnalysis}
          />
        ) : (
          <>
            {/* Executive Header & Quantitative KPI Strip */}
        <div className="border-b border-slate-200 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
              <span>Análise de Questões Abertas</span>
              <span aria-hidden="true">·</span>
              <span>
                {aiAnalysisState
                  ? `Fonte: ${displaySourceLabel}`
                  : uploadedCsv
                    ? `Fonte: Arquivo CSV (${uploadedCsv.fileName})`
                    : corpusText.trim()
                      ? "Fonte: Texto Colado / Amostra"
                      : "Nenhuma fonte carregada"}
              </span>
              {typeof displayTotalRespondents === "number" &&
                displayTotalRespondents > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular font-medium text-slate-700">
                      {displayTotalRespondents.toLocaleString("pt-BR")}{" "}
                      {displayTotalRespondents === 1
                        ? "respondente"
                        : "respondentes"}
                    </span>
                  </>
                )}
              <span aria-hidden="true">·</span>
              <span>
                {aiAnalysisState
                  ? aiAnalysisState.sourceMode === "antigravity-sandbox"
                    ? "Concluído: Sessão Antigravity (2 Agentes + Classificador)"
                    : "Concluído: 2 Agentes + Classificador"
                  : isLoadingAi
                    ? "Executando agentes ao vivo..."
                    : "Aguardando execução dos Agentes"}
              </span>
            </div>
            <h1
              className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight"
              style={{ textWrap: "balance" }}
            >
              Word Cloud & Relatório Estratégico de Questões Abertas
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
              {executiveSummary}
            </p>
          </div>

          {/* 4-Metric Quantitative Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border border-slate-200 bg-white rounded-xl p-4 shrink-0">
            <div>
              <div className="text-xs text-slate-500">Palavras nas Respostas</div>
              <div className="text-xl font-bold text-slate-900 font-mono-tabular mt-0.5">
                {displayTotalWordsRaw.toLocaleString("pt-BR")}
              </div>
            </div>
            <div className="border-l border-slate-100 pl-4">
              <div className="text-xs text-slate-500">Conectores Filtrados</div>
              <div className="text-xl font-bold text-slate-700 font-mono-tabular mt-0.5">
                {displayTotalConnectorsRemoved.toLocaleString("pt-BR")}
              </div>
            </div>
            <div className="border-l border-slate-100 pl-4">
              <div className="text-xs text-slate-500">Sinônimos Fundidos</div>
              <div className="text-xl font-bold text-indigo-700 font-mono-tabular mt-0.5">
                +{totalMergedSynonymsCount.toLocaleString("pt-BR")}
              </div>
            </div>
            <div className="border-l border-slate-100 pl-4">
              <div className="text-xs text-slate-500">Termos na Nuvem</div>
              <div className="text-xl font-bold text-slate-900 font-mono-tabular mt-0.5">
                {activeClusters.length}
              </div>
            </div>
          </div>
        </div>

        {/* Warning Banner if qualitative corpus exceeded 500k char limit */}
        {aiAnalysisState?.truncatedForQualitative && (
          <div
            role="status"
            className="border border-amber-200 bg-amber-50 text-amber-950 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Aviso de Volume:</strong> Quantificação e citações foram
              verificadas em 100% das respostas; apenas a leitura qualitativa
              utilizou amostra devido ao volume (&gt; 500 mil caracteres).
            </span>
          </div>
        )}

        {/* Error Notification Banner if AI call fails */}
        {aiError && (
          <div
            role="alert"
            className="border border-red-200 bg-red-50 text-red-900 rounded-xl px-4 py-3 space-y-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>
                  <strong>Aviso na análise com agentes:</strong> {aiError}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {liveTraces.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowErrorLogs((prev) => !prev)}
                    className="px-2.5 py-1 font-semibold text-red-800 bg-white border border-red-200 hover:bg-red-100 rounded-md transition-colors"
                  >
                    {showErrorLogs
                      ? "Ocultar log"
                      : `Ver log da última execução (${liveTraces.length} eventos)`}
                  </button>
                )}
                {currentUser.role === "admin" &&
                  /GEMINI_API_KEY/i.test(aiError) && (
                    <button
                      type="button"
                      onClick={() => setIsAdminModalOpen(true)}
                      className="px-2.5 py-1 font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md transition-colors"
                    >
                      Configurar API Gemini
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setAiError(null)}
                  className="font-semibold text-red-700 hover:underline"
                >
                  Fechar
                </button>
              </div>
            </div>

            {showErrorLogs && liveTraces.length > 0 && (
              <div className="bg-slate-950 text-slate-200 rounded-lg p-3 max-h-48 overflow-y-auto space-y-1.5 font-mono-tabular text-[11px]">
                {liveTraces.map((tr, idx) => (
                  <div
                    key={idx}
                    className="border-b border-slate-800/80 pb-1.5 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2 text-indigo-300 font-semibold">
                      <span>{tr.title}</span>
                      <span className="text-[10px] text-slate-400">
                        {tr.phase} · {tr.stepType}
                      </span>
                    </div>
                    {tr.detail && (
                      <div className="text-slate-300 mt-0.5 whitespace-pre-wrap break-words">
                        {tr.detail.slice(0, 260)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Primary 2-Column Workspace Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 4 cols: System Prompt, Survey Question, Direct CSV Attachment & Connector Filter */}
          <div className="lg:col-span-4">
            <CorpusInputPanel
              text={corpusText}
              onChangeText={handleChangeCorpusText}
              uploadedCsv={uploadedCsv}
              onChangeUploadedCsv={handleChangeUploadedCsv}
              config={analysisConfig}
              onChangeConfig={handleChangeConfig}
              onRunDeepAiAnalysis={handleRunDeepAiAnalysis}
              isLoadingAi={isLoadingAi}
              removedConnectorsTop={corpusStats.removedConnectorsTop}
              totalConnectorsRemoved={corpusStats.totalConnectorsRemoved}
            />
          </div>

          {/* Right 8 cols: Custom Design Studio + Word Cloud Canvas + Fluid Term Explanation + Fluid Analytical Report */}
          <div className="lg:col-span-8 space-y-6">
            <DesignStudioBar
              design={designConfig}
              onChangeDesign={setDesignConfig}
            />

            <WordCloudCanvas
              clusters={activeClusters}
              design={designConfig}
              selectedClusterId={selectedClusterId}
              onSelectCluster={setSelectedClusterId}
              isLoadingAi={isLoadingAi}
              liveTraces={interactionTraces}
              analysisStartedAt={analysisStartedAt}
              lastHeartbeatAt={lastHeartbeatAt}
              onRunAnalysis={handleRunDeepAiAnalysis}
              hasInputData={Boolean(effectiveTextForAnalysis.trim())}
              inputSummary={
                uploadedCsv
                  ? `Pergunta detectada no CSV: "${uploadedCsv.detectedQuestion || analysisConfig.surveyQuestion}". ${uploadedCsv.rowCount.toLocaleString("pt-BR")} respostas prontas para os 2 agentes Antigravity + Classificador.`
                  : corpusText.trim()
                    ? `${corpusStats.totalRespondents.toLocaleString("pt-BR")} respostas prontas para os 2 agentes Antigravity + Classificador.`
                    : undefined
              }
            />

            {aiAnalysisState && (
              <SynonymClusterInspector
                clusters={activeClusters}
                selectedClusterId={selectedClusterId}
                onSelectCluster={setSelectedClusterId}
                onMergeClusters={handleMergeClusters}
                onRemoveAsConnector={handleRemoveAsConnector}
                onRenameCanonical={handleRenameCanonical}
                onDeepDiveCluster={handleDeepDiveCluster}
                isDeepDivingCluster={isDeepDivingCluster}
                analyticalReport={analyticalReport}
                step1Reflection={step1Reflection}
                interactionTraces={interactionTraces}
                sourceMode={sourceMode}
                onOpenSaveAndExportModal={() => setIsSaveModalOpen(true)}
              />
            )}
          </div>
        </div>
          </>
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-slate-200 bg-white px-6 py-4 mt-10">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            LéxicoNuvem — Inteligência Qualitativa para Questões Abertas
          </div>
          <div className="flex items-center gap-3">
            <span>Exportação SVG, PNG, CSV e Markdown</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
              <BrainCircuit className="w-3.5 h-3.5 text-indigo-600" />
              Sessão Antigravity · 2 Agentes + Classificador
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
