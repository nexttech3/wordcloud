import React, { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  AnalysisConfig,
  analyzePortugueseCorpus,
  buildFluidAnalyticalReport,
  buildGeneralStrategicFindings,
  ClusterSubtheme,
  extractContextualNuancesForCluster,
  InteractionStepTrace,
  mergeTwoClusters,
  UploadedCsvFile,
  WordCluster,
} from "./utils/portugueseNlp";
import { CloudDesignConfig } from "./utils/cloudLayout";
import {
  DEFAULT_INTERCEPT_SYSTEM_PROMPT,
  SAMPLE_CORPORA,
} from "./utils/sampleCorpora";
import { CorpusInputPanel } from "./components/CorpusInputPanel";
import { DesignStudioBar } from "./components/DesignStudioBar";
import { WordCloudCanvas } from "./components/WordCloudCanvas";
import { SynonymClusterInspector } from "./components/SynonymClusterInspector";
import { AuthGateScreen, AuthenticatedUser } from "./components/AuthGateScreen";
import { AdminModuleModal } from "./components/AdminModuleModal";
import { SavedAnalysisRecord } from "./utils/analysisExport";

const SavedAnalysesModal = lazy(() =>
  import("./components/SavedAnalysesModal").then((m) => ({
    default: m.SavedAnalysesModal,
  }))
);
import {
  AlertCircle,
  AlertTriangle,
  BookmarkCheck,
  BrainCircuit,
  LogOut,
  RotateCcw,
  Shield,
} from "lucide-react";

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
  const [isSavedAnalysesModalOpen, setIsSavedAnalysesModalOpen] =
    useState<boolean>(false);

  useEffect(() => {
    let mounted = true;
    Promise.allSettled([
      fetch("/api/auth/status", { credentials: "same-origin" }).then((r) =>
        r.json()
      ),
      fetch("/api/auth/me", { credentials: "same-origin" }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([statusResult, meResult]) => {
        if (!mounted) return;
        if (statusResult.status === "fulfilled" && statusResult.value) {
          setRequiresInitialSetup(Boolean(statusResult.value.requiresSetup));
          if (statusResult.value.defaultAdminEmailHint) {
            setDefaultAdminEmailHint(
              statusResult.value.defaultAdminEmailHint
            );
          }
        }
        if (
          meResult.status === "fulfilled" &&
          meResult.value &&
          meResult.value.user
        ) {
          setCurrentUser(meResult.value.user as AuthenticatedUser);
        }
      })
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
    setIsSavedAnalysesModalOpen(false);
  };

  const [corpusText, setCorpusText] = useState<string>(SAMPLE_CORPORA[0].text);
  const [uploadedCsv, setUploadedCsv] = useState<UploadedCsvFile | null>(null);

  const [analysisConfig, setAnalysisConfig] = useState<AnalysisConfig>({
    systemPrompt: DEFAULT_INTERCEPT_SYSTEM_PROMPT,
    surveyQuestion: SAMPLE_CORPORA[0].surveyQuestion,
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

  // Active text for instant pre-counting (comes from the attached CSV rows when a CSV is uploaded, or from the manual textarea)
  const effectiveTextForPreCount = useMemo(
    () =>
      uploadedCsv ? uploadedCsv.extractedResponsesText : corpusText,
    [uploadedCsv, corpusText]
  );

  // Fast deterministic pre-count & connector removal + fluid preliminary report
  const localAnalysis = useMemo(
    () => analyzePortugueseCorpus(effectiveTextForPreCount, analysisConfig),
    [effectiveTextForPreCount, analysisConfig]
  );

  const [aiAnalysisState, setAiAnalysisState] =
    useState<AiAnalysisState | null>(null);
  const [localManualClusters, setLocalManualClusters] = useState<
    WordCluster[] | null
  >(null);
  const [liveTraces, setLiveTraces] = useState<InteractionStepTrace[]>([]);

  const activeClusters = useMemo(
    () =>
      aiAnalysisState?.clusters ??
      localManualClusters ??
      localAnalysis.clusters,
    [aiAnalysisState, localManualClusters, localAnalysis.clusters]
  );

  const analyticalReport =
    aiAnalysisState?.analyticalReport ?? localAnalysis.analyticalReport;

  const executiveSummary =
    aiAnalysisState?.executiveSummary ??
    (uploadedCsv
      ? `Arquivo CSV "${uploadedCsv.fileName}" (${uploadedCsv.rowCount} respostas) pronto para análise direta no Sandbox. Clique em "Analisar CSV" para executar.`
      : localAnalysis.executiveSummary);

  const step1Reflection = aiAnalysisState?.step1Reflection ?? null;
  const sourceMode = aiAnalysisState?.sourceMode ?? "local-preview";
  const displayTotalWordsRaw =
    aiAnalysisState?.totalWordsRaw ?? localAnalysis.totalWordsRaw;
  const displayTotalConnectorsRemoved =
    aiAnalysisState?.totalConnectorsRemoved ??
    localAnalysis.totalConnectorsRemoved;
  const displayTotalRespondents =
    aiAnalysisState?.totalRespondents ?? localAnalysis.totalRespondents;
  const displaySourceLabel =
    aiAnalysisState?.sourceLabel ??
    (uploadedCsv ? uploadedCsv.fileName : "Pesquisa Intercept Brasil");

  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(
    localAnalysis.clusters[0]?.id || null
  );
  const [isLoadingAi, setIsLoadingAi] = useState<boolean>(false);
  const [isDeepDivingCluster, setIsDeepDivingCluster] =
    useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const interactionTraces = isLoadingAi
    ? liveTraces
    : aiAnalysisState?.interactionTraces ?? [];

  const handleChangeCorpusText = (newText: string) => {
    setCorpusText(newText);
    setAiAnalysisState(null);
    setLocalManualClusters(null);
    setAiError(null);
  };

  const handleChangeUploadedCsv = (csv: UploadedCsvFile | null) => {
    setUploadedCsv(csv);
    setAiAnalysisState(null);
    setLocalManualClusters(null);
    setAiError(null);
  };

  const handleChangeConfig = (nextConfig: AnalysisConfig) => {
    setAnalysisConfig(nextConfig);
    if (!aiAnalysisState) {
      setLocalManualClusters(null);
    }
  };

  const handleMergeClusters = (targetId: string, sourceId: string) => {
    if (aiAnalysisState) {
      setAiAnalysisState((prev) =>
        prev
          ? {
              ...prev,
              clusters: mergeTwoClusters(prev.clusters, targetId, sourceId),
            }
          : prev
      );
    } else {
      setLocalManualClusters((prev) =>
        mergeTwoClusters(prev ?? localAnalysis.clusters, targetId, sourceId)
      );
    }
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
    } else {
      setLocalManualClusters(null);
    }
  };

  const handleRenameCanonical = (clusterId: string, newName: string) => {
    if (aiAnalysisState) {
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
    } else {
      setLocalManualClusters((prev) =>
        (prev ?? localAnalysis.clusters).map((c) =>
          c.id === clusterId ? { ...c, canonical: newName } : c
        )
      );
    }
  };

  const handleDeepDiveCluster = async (
    cluster: WordCluster,
    customFocusQuestion?: string
  ) => {
    setIsDeepDivingCluster(true);
    setAiError(null);
    try {
      const sentences = effectiveTextForPreCount
        .split(/(?<=[.!?;\n])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 15);
      const variantWords = cluster.synonyms.map((s) => s.word.toLowerCase());
      const matchingResponses = sentences.filter((s) => {
        const lower = s.toLowerCase();
        return (
          lower.includes(cluster.canonical.toLowerCase()) ||
          variantWords.some((w) => lower.includes(w))
        );
      });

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
              : sentences.slice(0, 12),
          surveyQuestion: analysisConfig.surveyQuestion,
          systemPrompt: analysisConfig.systemPrompt,
          customFocusQuestion,
          previousInteractionId: aiAnalysisState?.baseInteractionId || undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(
          data.error || "Falha ao aprofundar explicação deste termo."
        );
      }

      const applyClusterUpdate = (list: WordCluster[]): WordCluster[] =>
        list.map((c) => {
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
        });

      if (aiAnalysisState) {
        setAiAnalysisState((prev) =>
          prev ? { ...prev, clusters: applyClusterUpdate(prev.clusters) } : prev
        );
      } else {
        setLocalManualClusters((prev) =>
          applyClusterUpdate(prev ?? localAnalysis.clusters)
        );
      }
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
    if (!effectiveTextForPreCount.trim() || localAnalysis.clusters.length === 0)
      return;
    setIsLoadingAi(true);
    setAiError(null);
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
          rawCorpusText: effectiveTextForPreCount,
          rawCsvContent: uploadedCsv?.rawCsvContent || undefined,
          csvFileName: uploadedCsv?.fileName || undefined,
          preAggregatedClusters: localAnalysis.clusters.map((c) => ({
            canonical: c.canonical,
            totalCount: c.totalCount,
            synonyms: c.synonyms,
          })),
          systemPrompt: analysisConfig.systemPrompt,
          surveyQuestion: analysisConfig.surveyQuestion,
          executionMode: analysisConfig.executionMode,
          customStopwords: analysisConfig.customStopwords,
          maxTerms: analysisConfig.maxClusters,
        }),
      });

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
          nuances?: string[];
          subthemes?: ClusterSubtheme[];
          associatedThemes?: string[];
          synonyms: { word: string; count: number }[];
        }[];
      }) => {
        if (data.error) {
          throw new Error(data.error);
        }
        if (Array.isArray(data.clusters) && data.clusters.length > 0) {
          const sentences = effectiveTextForPreCount
            .split(/(?<=[.!?;\n])\s+/)
            .map((s) => s.trim())
            .filter((s) => s.length > 15);

          const totalResp =
            typeof data.totalRespondents === "number" &&
            data.totalRespondents > 0
              ? data.totalRespondents
              : localAnalysis.totalRespondents;

          const mappedClusters: WordCluster[] = data.clusters.map(
            (item, idx: number) => {
              const topWords = (item.synonyms || [])
                .slice(0, 4)
                .map((s) => s.word.toLowerCase());
              const matchingSentences = sentences.filter((s) =>
                topWords.some((w) => s.toLowerCase().includes(w))
              );
              const contexts = matchingSentences
                .slice(0, 3)
                .map((s) => (s.length > 210 ? s.slice(0, 207) + "..." : s));

              const fallbackExtracted = extractContextualNuancesForCluster(
                item.canonical,
                item.category || "Temas Estratégicos",
                matchingSentences,
                sentences
              );

              const fluidText =
                item.strategicExplanation ||
                item.rationale ||
                fallbackExtracted.strategicExplanation;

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
                category: item.category || "Temas Estratégicos",
                rationale: fluidText,
                strategicExplanation: fluidText,
                synonyms: item.synonyms || [
                  { word: item.canonical.toLowerCase(), count: item.totalCount },
                ],
                contexts,
                nuances:
                  Array.isArray(item.nuances) && item.nuances.length > 0
                    ? item.nuances
                    : fallbackExtracted.nuances,
                subthemes:
                  Array.isArray(item.subthemes) && item.subthemes.length > 0
                    ? item.subthemes
                    : fallbackExtracted.subthemes,
                associatedThemes:
                  Array.isArray(item.associatedThemes) &&
                  item.associatedThemes.length > 0
                    ? item.associatedThemes
                    : fallbackExtracted.associatedThemes,
              };
            }
          );

          mappedClusters.sort((a, b) => b.totalCount - a.totalCount);

          const fallbackFindings = buildGeneralStrategicFindings(mappedClusters);
          const finalReport =
            data.analyticalReport ||
            data.step1Reflection ||
            buildFluidAnalyticalReport(
              mappedClusters,
              fallbackFindings,
              analysisConfig.surveyQuestion
            );
          const finalSummary =
            data.executiveSummary || localAnalysis.executiveSummary;

          setAiAnalysisState({
            clusters: mappedClusters,
            analyticalReport: finalReport,
            executiveSummary: finalSummary,
            step1Reflection: data.step1Reflection || null,
            interactionTraces: [...collectedTraces],
            baseInteractionId:
              data.quantInteractionId || data.lastInteractionId || null,
            sourceMode: data.sourceMode || "interactions-2step",
            totalWordsRaw: localAnalysis.totalWordsRaw,
            totalConnectorsRemoved: localAnalysis.totalConnectorsRemoved,
            totalRespondents: totalResp,
            sourceLabel: uploadedCsv
              ? uploadedCsv.fileName
              : "Pesquisa Intercept Brasil",
            truncatedForQualitative: Boolean(data.truncatedForQualitative),
          });
          setLocalManualClusters(null);
          setSelectedClusterId(mappedClusters[0]?.id || null);
          receivedFinalResult = true;
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIdx = buffer.indexOf("\n");
        while (newlineIdx !== -1) {
          const line = buffer.slice(0, newlineIdx).trim();
          buffer = buffer.slice(newlineIdx + 1);
          newlineIdx = buffer.indexOf("\n");

          if (!line) continue;
          const event = JSON.parse(line);
          if (event.type === "trace" && event.trace) {
            collectedTraces.push(event.trace as InteractionStepTrace);
            setLiveTraces((prev) => [...prev, event.trace]);
          } else if (event.type === "error") {
            throw new Error(
              event.error || "Erro durante o processamento na Interactions API."
            );
          } else if (event.type === "result" && event.data) {
            applyFinalData(event.data);
          }
        }
      }

      // Process any remaining line in buffer
      if (buffer.trim() && !receivedFinalResult) {
        const event = JSON.parse(buffer.trim());
        if (event.type === "error") {
          throw new Error(event.error);
        } else if (event.type === "result" && event.data) {
          applyFinalData(event.data);
        }
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro de comunicação com o servidor da Interactions API.";
      setAiError(msg);
    } finally {
      setIsLoadingAi(false);
    }
  };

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
      <header className="flex items-center justify-between gap-4 px-6 py-4 bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display">
            LéxicoNuvem
          </span>
          <span className="hidden md:inline text-xs text-slate-400">
            · Inteligência em Questões Abertas (Intercept Brasil)
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden sm:inline-block text-xs text-slate-500 font-mono-tabular">
            {currentUser.email}
          </span>

          <button
            type="button"
            onClick={() => setIsSavedAnalysesModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <BookmarkCheck className="w-3.5 h-3.5 text-indigo-600" />
            Salvar / Análises Salvas
          </button>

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

          <button
            type="button"
            onClick={handleRunDeepAiAnalysis}
            disabled={isLoadingAi || !effectiveTextForPreCount.trim()}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {isLoadingAi
              ? "Executando Reflexão e Relatório..."
              : uploadedCsv
                ? `Analisar CSV (${uploadedCsv.fileName})`
                : "Executar Análise Completa"}
          </button>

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

      {isSavedAnalysesModalOpen && (
        <Suspense fallback={null}>
          <SavedAnalysesModal
            isOpen={isSavedAnalysesModalOpen}
            onClose={() => setIsSavedAnalysesModalOpen(false)}
            authToken={authToken}
            currentUser={currentUser}
            currentAnalysis={{
              surveyQuestion: analysisConfig.surveyQuestion,
              executiveSummary,
              analyticalReport,
              sourceLabel: displaySourceLabel,
              totalWordsRaw: displayTotalWordsRaw,
              totalConnectorsRemoved: displayTotalConnectorsRemoved,
              totalRespondents: displayTotalRespondents,
              clusters: activeClusters,
            }}
            onLoadSavedAnalysis={(saved: SavedAnalysisRecord) => {
              setAnalysisConfig((prev) => ({
                ...prev,
                surveyQuestion: saved.surveyQuestion || prev.surveyQuestion,
              }));
              setAiAnalysisState({
                clusters: saved.clusters,
                analyticalReport: saved.analyticalReport,
                executiveSummary: saved.executiveSummary,
                step1Reflection: null,
                interactionTraces: [],
                baseInteractionId: null,
                sourceMode: "interactions-2step",
                totalWordsRaw: saved.totalWordsRaw,
                totalConnectorsRemoved: saved.totalConnectorsRemoved,
                totalRespondents: saved.totalRespondents,
                sourceLabel: saved.sourceLabel || saved.title,
              });
              setLocalManualClusters(null);
              setSelectedClusterId(saved.clusters[0]?.id || null);
            }}
          />
        </Suspense>
      )}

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
        {/* Executive Header & Quantitative KPI Strip */}
        <div className="border-b border-slate-200 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
              <span>Pesquisa de Leitores Intercept Brasil</span>
              <span aria-hidden="true">·</span>
              <span>
                {aiAnalysisState
                  ? `Fonte: ${displaySourceLabel}`
                  : uploadedCsv
                    ? `Fonte: Arquivo CSV (${uploadedCsv.fileName})`
                    : "Fonte: Respostas de Demonstração / Colagem"}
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
                {sourceMode === "interactions-2step"
                  ? "Concluído: 2 Agentes (Python Code Execution + High Thinking)"
                  : sourceMode === "antigravity-sandbox"
                    ? "Concluído: 2 Agentes (Sandbox Python + High Thinking)"
                    : "Pré-contagem Instantânea"}
              </span>
              {aiAnalysisState && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAiAnalysisState(null);
                      setLocalManualClusters(null);
                    }}
                    className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-medium"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Voltar à pré-contagem local
                  </button>
                </>
              )}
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
              <strong>Aviso de Volume:</strong> O corpus ultrapassou 500.000
              caracteres; o Agente Qualitativo recebeu os primeiros 500.000
              caracteres para manter a janela de contexto, enquanto o Sandbox
              Python processou o arquivo CSV completo.
            </span>
          </div>
        )}

        {/* Error Notification Banner if AI call fails */}
        {aiError && (
          <div
            role="alert"
            className="border border-red-200 bg-red-50 text-red-900 rounded-xl px-4 py-3 flex items-center justify-between gap-4 text-xs"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>
                <strong>Aviso na Interactions API:</strong> {aiError} (Mantendo pré-contagem sem conectores ativa).
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAiError(null)}
              className="font-semibold text-red-700 hover:underline shrink-0"
            >
              Fechar
            </button>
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
              removedConnectorsTop={localAnalysis.removedConnectorsTop}
              totalConnectorsRemoved={localAnalysis.totalConnectorsRemoved}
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
            />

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
              onOpenSaveAndExportModal={() =>
                setIsSavedAnalysesModalOpen(true)
              }
            />
          </div>
        </div>
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-slate-200 bg-white px-6 py-4 mt-10">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            LéxicoNuvem — Inteligência Qualitativa para Questões Abertas (Intercept Brasil)
          </div>
          <div className="flex items-center gap-3">
            <span>Exportação SVG, PNG, CSV e Markdown</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
              <BrainCircuit className="w-3.5 h-3.5 text-indigo-600" />
              2 Agentes em Paralelo · Interactions API & Sandbox Python
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
