import React, { useEffect, useState } from "react";
import {
  formatAnalysisAsCompleteCsv,
  formatAnalysisAsMarkdown,
  sanitizeSavedAnalysisPayload,
  sanitizeTags,
  SavedAnalysisRecord,
  triggerFileDownload,
} from "../utils/analysisExport";
import { CloudDesignConfig } from "../utils/cloudLayout";
import { WordCluster } from "../utils/portugueseNlp";
import { AuthenticatedUser } from "./AuthGateScreen";
import {
  AlertTriangle,
  BookmarkCheck,
  BookOpen,
  Check,
  CheckCircle2,
  CopyPlus,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  Link2,
  Lock,
  Save,
  X,
} from "lucide-react";

export interface ActiveSavedAnalysisMeta {
  id: string;
  title: string;
  visibility: "team" | "private";
  tags: string[];
  authorId: string;
}

interface SaveAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  authToken: string | null;
  currentUser: AuthenticatedUser;
  activeSavedMeta: ActiveSavedAnalysisMeta | null;
  currentAnalysis: {
    surveyQuestion: string;
    executiveSummary: string;
    analyticalReport: string;
    sourceLabel: string;
    totalWordsRaw: number;
    totalConnectorsRemoved: number;
    totalRespondents?: number;
    clusters: WordCluster[];
    designConfig: CloudDesignConfig;
    step1Reflection: string | null;
    sourceMode: "interactions-2step" | "antigravity-sandbox";
  };
  onSavedSuccess: (saved: SavedAnalysisRecord) => void;
  onGoToLibrary: () => void;
  onViewSavedAnalysis: (saved: SavedAnalysisRecord) => void;
}

export const SaveAnalysisModal: React.FC<SaveAnalysisModalProps> = ({
  isOpen,
  onClose,
  authToken,
  currentUser,
  activeSavedMeta,
  currentAnalysis,
  onSavedSuccess,
  onGoToLibrary,
  onViewSavedAnalysis,
}) => {
  const canUpdateExisting = Boolean(
    activeSavedMeta &&
      (currentUser.role === "admin" ||
        activeSavedMeta.authorId === currentUser.id)
  );

  const [saveMode, setSaveMode] = useState<"update" | "copy">(
    canUpdateExisting ? "update" : "copy"
  );
  const [titleInput, setTitleInput] = useState("");
  const [visibility, setVisibility] = useState<"team" | "private">("team");
  const [tagsInput, setTagsInput] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedRecord, setSavedRecord] = useState<SavedAnalysisRecord | null>(
    null
  );
  const [copiedLink, setCopiedLink] = useState(false);

  const hasClusters = currentAnalysis.clusters.length > 0;

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSavedRecord(null);
    setCopiedLink(false);

    if (activeSavedMeta) {
      setSaveMode(canUpdateExisting ? "update" : "copy");
      setTitleInput(activeSavedMeta.title.slice(0, 160));
      setVisibility(activeSavedMeta.visibility);
      setTagsInput((activeSavedMeta.tags || []).join(", "));
    } else {
      setSaveMode("copy");
      const defaultTitle = currentAnalysis.sourceLabel
        ? `Análise: ${currentAnalysis.sourceLabel}`
        : `Pesquisa — ${new Date().toLocaleDateString("pt-BR")}`;
      setTitleInput(defaultTitle.slice(0, 120));
      setVisibility("team");
      setTagsInput("");
    }
  }, [isOpen, activeSavedMeta, canUpdateExisting, currentAnalysis.sourceLabel]);

  if (!isOpen) return null;

  const parsedTags = sanitizeTags(
    tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
  );

  const handleSubmitSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasClusters || isSaving) return;

    setIsSaving(true);
    setErrorMsg(null);
    setSavedRecord(null);

    try {
      const sanitized = sanitizeSavedAnalysisPayload({
        id:
          saveMode === "update" && activeSavedMeta
            ? activeSavedMeta.id
            : undefined,
        title: titleInput,
        surveyQuestion: currentAnalysis.surveyQuestion,
        executiveSummary: currentAnalysis.executiveSummary,
        analyticalReport: currentAnalysis.analyticalReport,
        sourceLabel: currentAnalysis.sourceLabel,
        totalWordsRaw: currentAnalysis.totalWordsRaw,
        totalConnectorsRemoved: currentAnalysis.totalConnectorsRemoved,
        totalRespondents: currentAnalysis.totalRespondents,
        clusters: currentAnalysis.clusters,
        designConfig: currentAnalysis.designConfig,
        tags: parsedTags,
        step1Reflection: currentAnalysis.step1Reflection,
        sourceMode: currentAnalysis.sourceMode,
        visibility,
        authorId: currentUser.id,
        authorName: currentUser.name,
      });

      const isUpdating = saveMode === "update" && activeSavedMeta && canUpdateExisting;
      const endpoint = isUpdating
        ? `/api/saved-analyses/${encodeURIComponent(activeSavedMeta.id)}`
        : "/api/saved-analyses";

      const response = await fetch(endpoint, {
        method: isUpdating ? "PUT" : "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify(sanitized),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.error || !data.analysis) {
        throw new Error(
          (data as { error?: string }).error ||
            "Não foi possível salvar a análise."
        );
      }

      const persisted = data.analysis as SavedAnalysisRecord;
      setSavedRecord(persisted);
      onSavedSuccess(persisted);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Erro ao salvar análise."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopySavedLink = async () => {
    if (!savedRecord) return;
    const url = `${window.location.origin}/?analise=${encodeURIComponent(savedRecord.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleExportMd = () => {
    const md = formatAnalysisAsMarkdown({
      title: titleInput || "Relatório Analítico",
      surveyQuestion: currentAnalysis.surveyQuestion,
      executiveSummary: currentAnalysis.executiveSummary,
      analyticalReport: currentAnalysis.analyticalReport,
      sourceLabel: currentAnalysis.sourceLabel,
      authorName: currentUser.name,
      clusters: currentAnalysis.clusters,
    });
    triggerFileDownload(
      `relatorio-lexiconuvem-${Date.now()}.md`,
      md,
      "text/markdown;charset=utf-8"
    );
  };

  const handleExportCsv = () => {
    const csv = formatAnalysisAsCompleteCsv({
      title: titleInput || "Relatório Analítico",
      surveyQuestion: currentAnalysis.surveyQuestion,
      clusters: currentAnalysis.clusters,
    });
    triggerFileDownload(
      `analise-completa-${Date.now()}.csv`,
      csv,
      "text/csv;charset=utf-8"
    );
  };

  const handleExportJson = () => {
    const jsonStr = JSON.stringify(
      {
        title: titleInput || "Relatório Analítico",
        exportedAt: new Date().toISOString(),
        authorName: currentUser.name,
        tags: parsedTags,
        ...currentAnalysis,
      },
      null,
      2
    );
    triggerFileDownload(
      `analise-lexiconuvem-${Date.now()}.json`,
      jsonStr,
      "application/json;charset=utf-8"
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-analysis-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-xl my-8 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
              <BookmarkCheck className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="save-analysis-modal-title"
                className="text-lg font-bold text-slate-900 font-display"
              >
                Salvar na Biblioteca & Exportar
              </h2>
              <p className="text-xs text-slate-500">
                Salve a nuvem, o visual configurado e o relatório para consulta da equipe
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de salvamento"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
            {errorMsg}
          </div>
        )}

        {savedRecord && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
            <div className="flex items-start gap-2 text-xs text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong>“{savedRecord.title}”</strong> salva com sucesso na
                Biblioteca!{" "}
                {savedRecord.visibility === "team"
                  ? "Todos os usuários autenticados já podem consultá-la."
                  : "Salva como análise privada (visível apenas para você e admins)."}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-6">
              <button
                type="button"
                onClick={handleCopySavedLink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Link copiado!
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    Copiar link da análise
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewSavedAnalysis(savedRecord);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
              >
                Abrir visualização
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToLibrary();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 hover:underline"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Ver na Biblioteca
              </button>
            </div>
          </div>
        )}

        {/* Save Form (Blocked cleanly if no clusters generated yet) */}
        {!hasClusters ? (
          <div className="border border-amber-200 bg-amber-50 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">
                Nenhuma análise pronta para salvar ainda
              </div>
              <p className="text-amber-900 leading-relaxed">
                Execute a análise com os agentes no Estúdio antes de salvar na
                Biblioteca. Caso queira consultar análises anteriores da equipe,
                acesse a aba <strong>Biblioteca</strong> no topo.
              </p>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmitSave}
            className="border border-indigo-200 bg-indigo-50/40 rounded-xl p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                <Save className="w-4 h-4 text-indigo-600" />
                Publicar / Atualizar na Biblioteca do App
              </h3>
              <span className="text-[11px] font-mono-tabular text-indigo-700 bg-white border border-indigo-200 px-2 py-0.5 rounded">
                {currentAnalysis.clusters.length} termos na nuvem
              </span>
            </div>

            {canUpdateExisting && activeSavedMeta && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSaveMode("update")}
                  className={`flex items-center gap-2 px-3 py-2 text-xs rounded-lg border text-left transition-colors ${
                    saveMode === "update"
                      ? "bg-white border-indigo-500 text-indigo-950 font-semibold ring-1 ring-indigo-500"
                      : "bg-white/60 border-indigo-200 text-slate-600 hover:bg-white"
                  }`}
                >
                  <Save className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <div>
                    <div>Atualizar análise existente</div>
                    <div className="text-[10px] font-normal text-slate-500">
                      Mantém o mesmo link compartilhável
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSaveMode("copy")}
                  className={`flex items-center gap-2 px-3 py-2 text-xs rounded-lg border text-left transition-colors ${
                    saveMode === "copy"
                      ? "bg-white border-indigo-500 text-indigo-950 font-semibold ring-1 ring-indigo-500"
                      : "bg-white/60 border-indigo-200 text-slate-600 hover:bg-white"
                  }`}
                >
                  <CopyPlus className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <div>
                    <div>Salvar como nova cópia</div>
                    <div className="text-[10px] font-normal text-slate-500">
                      Cria um novo item na Biblioteca
                    </div>
                  </div>
                </button>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="save-analysis-title"
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  Título da análise
                </label>
                <input
                  id="save-analysis-title"
                  type="text"
                  required
                  maxLength={160}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Ex: Pesquisa Leitores Q1 — Prioridades Editoriais"
                  className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-indigo-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-xs font-semibold text-slate-800 mb-1">
                    Visibilidade
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setVisibility("team")}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-lg border transition-colors ${
                        visibility === "team"
                          ? "bg-indigo-600 border-indigo-600 text-white font-semibold"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      Equipe
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibility("private")}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-lg border transition-colors ${
                        visibility === "private"
                          ? "bg-slate-800 border-slate-800 text-white font-semibold"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Privada
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="save-analysis-tags"
                    className="block text-xs font-semibold text-slate-800 mb-1"
                  >
                    Tags (opcional, separadas por vírgula)
                  </label>
                  <input
                    id="save-analysis-tags"
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="ex: 2026, eleicoes, clima"
                    className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-indigo-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSaving || !titleInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                {isSaving
                  ? "Salvando..."
                  : saveMode === "update" && canUpdateExisting
                    ? "Atualizar na Biblioteca"
                    : "Salvar na Biblioteca"}
              </button>
            </div>
          </form>
        )}

        {/* Export Section */}
        <div className="border border-slate-200 bg-slate-50/70 rounded-xl p-4 space-y-3">
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Download className="w-4 h-4 text-indigo-600" />
              Exportar Arquivos da Análise Atual
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Inclui pergunta de contexto, relatório analítico fluido, termos, sinônimos e explicações
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={!hasClusters}
              onClick={handleExportMd}
              className="flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-900 disabled:opacity-40 transition-colors"
            >
              <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
              Relatório (.MD)
            </button>

            <button
              type="button"
              disabled={!hasClusters}
              onClick={handleExportCsv}
              className="flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-900 disabled:opacity-40 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
              Planilha (.CSV)
            </button>

            <button
              type="button"
              disabled={!hasClusters}
              onClick={handleExportJson}
              className="flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 disabled:opacity-40 transition-colors"
            >
              <Download className="w-4 h-4 text-slate-600 shrink-0" />
              Pacote (.JSON)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
