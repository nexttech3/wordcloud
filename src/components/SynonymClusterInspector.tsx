import React, { useMemo, useState } from "react";
import { InteractionStepTrace, WordCluster } from "../utils/portugueseNlp";
import {
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  GitMerge,
  MessageSquareQuote,
  Sparkles,
  Trash2,
} from "lucide-react";

interface SynonymClusterInspectorProps {
  clusters: WordCluster[];
  selectedClusterId: string | null;
  onSelectCluster: (id: string) => void;
  onMergeClusters: (targetId: string, sourceId: string) => void;
  onRemoveAsConnector: (cluster: WordCluster) => void;
  onRenameCanonical: (clusterId: string, newName: string) => void;
  onDeepDiveCluster: (
    cluster: WordCluster,
    customFocusQuestion?: string
  ) => Promise<void>;
  isDeepDivingCluster: boolean;
  analyticalReport: string;
  step1Reflection: string | null;
  interactionTraces: InteractionStepTrace[];
  sourceMode?: "local-preview" | "interactions-2step" | "antigravity-sandbox";
  onOpenSaveAndExportModal?: () => void;
  readOnly?: boolean;
}

export const SynonymClusterInspector: React.FC<
  SynonymClusterInspectorProps
> = ({
  clusters,
  selectedClusterId,
  onSelectCluster,
  onMergeClusters,
  onRemoveAsConnector,
  onRenameCanonical,
  onDeepDiveCluster,
  isDeepDivingCluster,
  analyticalReport,
  step1Reflection,
  interactionTraces,
  sourceMode = "local-preview",
  onOpenSaveAndExportModal,
  readOnly = false,
}) => {
  const [mergeTargetId, setMergeTargetId] = useState<string>("");
  const [editingCanonical, setEditingCanonical] = useState<string>("");
  const [isEditingName, setIsEditingName] = useState<boolean>(false);
  const [customFocusQuestion, setCustomFocusQuestion] = useState<string>("");
  const [showTermControls, setShowTermControls] = useState<boolean>(false);
  const [showPipelineSteps, setShowPipelineSteps] = useState<boolean>(false);
  const [copiedReport, setCopiedReport] = useState<boolean>(false);

  const selectedCluster = useMemo(
    () =>
      clusters.find((c) => c.id === selectedClusterId) || clusters[0] || null,
    [clusters, selectedClusterId]
  );

  const handleTriggerMerge = () => {
    if (!selectedCluster || !mergeTargetId) return;
    onMergeClusters(mergeTargetId, selectedCluster.id);
    onSelectCluster(mergeTargetId);
    setMergeTargetId("");
  };

  const handleStartRename = () => {
    if (!selectedCluster) return;
    setEditingCanonical(selectedCluster.canonical);
    setIsEditingName(true);
  };

  const handleSaveRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCluster || !editingCanonical.trim()) return;
    onRenameCanonical(selectedCluster.id, editingCanonical.trim());
    setIsEditingName(false);
  };

  const handleRunClusterDeepDive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCluster || isDeepDivingCluster) return;
    await onDeepDiveCluster(
      selectedCluster,
      customFocusQuestion.trim() || undefined
    );
    setCustomFocusQuestion("");
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(analyticalReport);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2200);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Explicação Estratégica Fluida ao Clicar em um Termo da Word Cloud */}
      {selectedCluster && (
        <section
          aria-label={`Explicação estratégica do termo ${selectedCluster.canonical}`}
          className="border border-slate-200 bg-white rounded-xl p-6 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-indigo-600">
                <span>
                  Termo Selecionado na Nuvem · {selectedCluster.category}
                </span>
                {sourceMode === "antigravity-sandbox" ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium">
                    Sessão Antigravity
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-medium">
                    Análise IA
                  </span>
                )}
              </div>

              {!readOnly && isEditingName ? (
                <form
                  onSubmit={handleSaveRename}
                  className="mt-1.5 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={editingCanonical}
                    onChange={(e) => setEditingCanonical(e.target.value)}
                    aria-label="Novo nome para o termo"
                    className="px-2.5 py-1 text-base font-bold text-slate-900 border border-indigo-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 text-xs font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700"
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingName(false)}
                    className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Cancelar
                  </button>
                </form>
              ) : (
                <h3 className="text-xl font-bold text-slate-900 mt-0.5">
                  {selectedCluster.canonical}
                </h3>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="text-right font-mono-tabular">
                <div>
                  <span className="text-xl font-bold text-indigo-700">
                    {selectedCluster.totalCount}
                  </span>{" "}
                  <span className="text-xs text-slate-500">
                    {selectedCluster.totalCount === 1
                      ? "menção aglutinada"
                      : "menções aglutinadas"}
                  </span>
                </div>
                {typeof selectedCluster.respondentCount === "number" && (
                  <div className="text-[11px] text-slate-500">
                    {selectedCluster.respondentCount}{" "}
                    {selectedCluster.respondentCount === 1
                      ? "respondente único"
                      : "respondentes únicos"}
                    {typeof selectedCluster.respondentPct === "number"
                      ? ` (${selectedCluster.respondentPct}%)`
                      : ""}
                  </div>
                )}
              </div>
              {!readOnly && (
                <>
                  <button
                    type="button"
                    onClick={() => onDeepDiveCluster(selectedCluster)}
                    disabled={isDeepDivingCluster}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {isDeepDivingCluster ? "Analisando..." : "Aprofundar com IA"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTermControls((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                  >
                    <span>Ajustar ou perguntar</span>
                    {showTermControls ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Fluid Strategic Explanation of what this term contains */}
          <div className="space-y-2">
            <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {selectedCluster.strategicExplanation || selectedCluster.rationale}
            </p>

            {/* Clean single-line list of merged synonyms */}
            <div className="text-xs text-slate-500 pt-1">
              <span className="font-semibold text-slate-700">
                Palavras e sinônimos reunidos aqui:{" "}
              </span>
              <span className="font-mono-tabular">
                {selectedCluster.synonyms
                  .map((s) => `${s.word} (${s.count}x)`)
                  .join(" · ")}
              </span>
            </div>
          </div>

          {/* Real reader quotes for this term */}
          {selectedCluster.contexts.length > 0 && (
            <div className="pt-2 space-y-2">
              <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <MessageSquareQuote className="w-3.5 h-3.5 text-slate-400" />
                <span>Exemplos reais nas respostas dos leitores:</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {selectedCluster.contexts.slice(0, 2).map((ctx, i) => (
                  <blockquote
                    key={i}
                    className="text-xs text-slate-600 bg-slate-50 border-l-2 border-indigo-400 rounded-r-lg px-3.5 py-2.5 leading-relaxed"
                  >
                    “{ctx}”
                  </blockquote>
                ))}
              </div>
            </div>
          )}

          {/* Subthemes, Qualitative Nuances & Associated Themes */}
          {((selectedCluster.subthemes && selectedCluster.subthemes.length > 0) ||
            (selectedCluster.nuances && selectedCluster.nuances.length > 0) ||
            (selectedCluster.associatedThemes &&
              selectedCluster.associatedThemes.length > 0)) && (
            <div className="pt-3 border-t border-slate-100 space-y-3">
              {selectedCluster.subthemes &&
                selectedCluster.subthemes.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-700">
                      Subtemas e ramificações identificadas:
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {selectedCluster.subthemes.map((st, idx) => (
                        <div
                          key={`${st.label}-${idx}`}
                          className="border border-slate-200/90 bg-slate-50/70 rounded-lg p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">
                              {st.label}
                            </span>
                            {st.weightLabel && (
                              <span className="text-[11px] font-mono-tabular text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded shrink-0">
                                {st.weightLabel}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {st.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {selectedCluster.nuances && selectedCluster.nuances.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-700">
                    Nuances qualitativas observadas:
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600 leading-relaxed">
                    {selectedCluster.nuances.map((nuance, idx) => (
                      <li key={idx}>{nuance}</li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedCluster.associatedThemes &&
                selectedCluster.associatedThemes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-slate-700 mr-1">
                      Temas correlacionados:
                    </span>
                    {selectedCluster.associatedThemes.map((theme, idx) => (
                      <span
                        key={`${theme}-${idx}`}
                        className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium"
                      >
                        {theme}
                      </span>
                    ))}
                  </div>
                )}
            </div>
          )}

          {/* Optional collapsible controls: ask AI a specific question about this term, rename, merge, or remove */}
          {!readOnly && showTermControls && (
            <div className="pt-4 border-t border-slate-100 space-y-4">
              <form
                onSubmit={handleRunClusterDeepDive}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={customFocusQuestion}
                  onChange={(e) => setCustomFocusQuestion(e.target.value)}
                  placeholder={`Fazer uma pergunta específica à IA sobre "${selectedCluster.canonical}" (ou clique em Aprofundar)...`}
                  className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
                <button
                  type="submit"
                  disabled={isDeepDivingCluster}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {isDeepDivingCluster
                    ? "Analisando termo..."
                    : "Aprofundar explicação com IA"}
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleStartRename}
                    className="px-2.5 py-1 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md font-medium"
                  >
                    Renomear termo
                  </button>

                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Selecionar termo para fundir"
                      value={mergeTargetId}
                      onChange={(e) => setMergeTargetId(e.target.value)}
                      className="px-2.5 py-1 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-md"
                    >
                      <option value="">Juntar com outro termo...</option>
                      {clusters
                        .filter((c) => c.id !== selectedCluster.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.canonical} ({c.totalCount}x)
                          </option>
                        ))}
                    </select>
                    {mergeTargetId && (
                      <button
                        type="button"
                        onClick={handleTriggerMerge}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700"
                      >
                        <GitMerge className="w-3 h-3" />
                        Juntar
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveAsConnector(selectedCluster)}
                  className="inline-flex items-center gap-1 text-red-700 hover:underline font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remover palavra da nuvem
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 2. Relatório Analítico Fluido da Pesquisa (Síntese Geral da Reflexão) */}
      <section
        aria-label="Relatório Analítico da Pesquisa"
        className="border border-slate-200 bg-white rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Relatório Analítico da Pesquisa
              </h3>
              <p className="text-xs text-slate-500">
                Leitura estratégica fluida gerada a partir da reflexão sobre a pergunta e os termos aglutinados
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(step1Reflection || interactionTraces.length > 0) && (
              <button
                type="button"
                onClick={() => setShowPipelineSteps((prev) => !prev)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
              >
                {showPipelineSteps
                  ? "Ocultar bastidores da reflexão"
                  : `Ver bastidores (${interactionTraces.length || 1} passos)`}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              {copiedReport ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar relatório</span>
                </>
              )}
            </button>
            {!readOnly && onOpenSaveAndExportModal && (
              <button
                type="button"
                onClick={onOpenSaveAndExportModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>Salvar / Exportar Resultado</span>
              </button>
            )}
          </div>
        </div>

        {/* Fluid Editorial Prose Report */}
        <div className="prose prose-slate max-w-none text-sm text-slate-800 leading-relaxed whitespace-pre-line">
          {analyticalReport}
        </div>

        {/* Optional collapsible Step-by-Step Reflection Trace */}
        {showPipelineSteps && (step1Reflection || interactionTraces.length > 0) && (
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
            {interactionTraces.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Registro de Execução dos Agentes ({interactionTraces.length} eventos):
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {interactionTraces.map((tr, idx) => (
                    <div
                      key={idx}
                      className="text-xs bg-slate-50 border border-slate-200/80 rounded-lg p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">
                          {tr.title}
                        </span>
                        <span className="text-[10px] font-mono-tabular text-slate-500 uppercase">
                          {tr.phase} · {tr.stepType}
                        </span>
                      </div>
                      {tr.detail && (
                        <p className="text-[11px] text-slate-600 whitespace-pre-wrap font-mono-tabular leading-relaxed">
                          {tr.detail}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {step1Reflection && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  Memória Bruta do Agente Qualitativo:
                </div>
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg p-3.5 leading-relaxed whitespace-pre-line">
                  {step1Reflection}
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
