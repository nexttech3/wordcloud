import React, { useMemo, useState } from "react";
import {
  formatAnalysisAsCompleteCsv,
  formatAnalysisAsMarkdown,
  SavedAnalysisRecord,
  triggerFileDownload,
} from "../utils/analysisExport";
import { CloudDesignConfig } from "../utils/cloudLayout";
import { AuthenticatedUser } from "./AuthGateScreen";
import { WordCloudCanvas } from "./WordCloudCanvas";
import { SynonymClusterInspector } from "./SynonymClusterInspector";
import {
  ArrowLeft,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  Link2,
  Lock,
  Tag,
  Trash2,
} from "lucide-react";

const DEFAULT_VIEWER_DESIGN: CloudDesignConfig = {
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
};

interface SavedAnalysisViewerProps {
  analysis: SavedAnalysisRecord;
  currentUser: AuthenticatedUser;
  onBackToLibrary: () => void;
  onOpenInStudio: (analysis: SavedAnalysisRecord) => void;
  onDeleteAnalysis: (id: string) => Promise<void>;
}

export const SavedAnalysisViewer: React.FC<SavedAnalysisViewerProps> = ({
  analysis,
  currentUser,
  onBackToLibrary,
  onOpenInStudio,
  onDeleteAnalysis,
}) => {
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(
    analysis.clusters[0]?.id || null
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const effectiveDesign = useMemo<CloudDesignConfig>(
    () => ({
      ...DEFAULT_VIEWER_DESIGN,
      ...(analysis.designConfig || {}),
    }),
    [analysis.designConfig]
  );

  const totalMergedSynonymsCount = useMemo(
    () =>
      analysis.clusters.reduce(
        (acc, c) => acc + Math.max(0, (c.synonyms?.length || 0) - 1),
        0
      ),
    [analysis.clusters]
  );

  const canModify =
    currentUser.role === "admin" || analysis.authorId === currentUser.id;

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/?analise=${encodeURIComponent(analysis.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExportMd = () => {
    const md = formatAnalysisAsMarkdown(analysis);
    triggerFileDownload(
      `${analysis.id}.md`,
      md,
      "text/markdown;charset=utf-8"
    );
  };

  const handleExportCsv = () => {
    const csv = formatAnalysisAsCompleteCsv(analysis);
    triggerFileDownload(`${analysis.id}.csv`, csv, "text/csv;charset=utf-8");
  };

  const handleExportJson = () => {
    const jsonStr = JSON.stringify(analysis, null, 2);
    triggerFileDownload(
      `${analysis.id}.json`,
      jsonStr,
      "application/json;charset=utf-8"
    );
  };

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    try {
      await onDeleteAnalysis(analysis.id);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb + Action Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToLibrary}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar para Biblioteca de Análises
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Link copiado!
              </>
            ) : (
              <>
                <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                Copiar Link
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportMd}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600" />
            .MD
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            .CSV
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            .JSON
          </button>

          <button
            type="button"
            onClick={() => onOpenInStudio(analysis)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Abrir no Estúdio
          </button>

          {canModify && !confirmDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Excluir análise"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Excluir
            </button>
          )}

          {canModify && confirmDelete && (
            <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
              <span className="text-[11px] font-medium text-red-900">
                Confirmar exclusão?
              </span>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-2 py-0.5 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded disabled:opacity-50"
              >
                {isDeleting ? "Excluindo..." : "Sim"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={isDeleting}
                className="px-1.5 py-0.5 text-[11px] text-slate-600 hover:text-slate-900"
              >
                Não
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Metadata & KPIs Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                  analysis.visibility === "private"
                    ? "bg-slate-100 border-slate-200 text-slate-700"
                    : "bg-indigo-50 border-indigo-200 text-indigo-800"
                }`}
              >
                {analysis.visibility === "private" ? (
                  <>
                    <Lock className="w-3 h-3" />
                    Privada
                  </>
                ) : (
                  <>
                    <Globe className="w-3 h-3" />
                    Compartilhada com a Equipe
                  </>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span>Fonte: {analysis.sourceLabel}</span>
              <span aria-hidden="true">·</span>
              <span>
                Por <strong>{analysis.authorName}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Criada em {new Date(analysis.createdAt).toLocaleString("pt-BR")}
              </span>
              {analysis.updatedAt !== analysis.createdAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Atualizada em{" "}
                    {new Date(analysis.updatedAt).toLocaleString("pt-BR")}
                  </span>
                </>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {analysis.title}
            </h1>

            {analysis.surveyQuestion && (
              <div className="bg-indigo-50/50 border-l-4 border-indigo-500 rounded-r-xl px-4 py-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                  Pergunta Geradora da Pesquisa
                </div>
                <p className="text-sm font-medium text-slate-900 mt-0.5">
                  “{analysis.surveyQuestion}”
                </p>
              </div>
            )}

            <p className="text-sm text-slate-600 leading-relaxed">
              {analysis.executiveSummary}
            </p>

            {analysis.tags && analysis.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Tag className="w-3.5 h-3.5 text-slate-400" />
                {analysis.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-xs text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 4-Metric Quantitative Summary */}
          <div className="grid grid-cols-2 gap-4 border border-slate-200 bg-slate-50/60 rounded-xl p-4 shrink-0 lg:w-80">
            <div>
              <div className="text-xs text-slate-500">
                {typeof analysis.totalRespondents === "number" &&
                analysis.totalRespondents > 0
                  ? "Respondentes"
                  : "Palavras Totais"}
              </div>
              <div className="text-xl font-bold text-slate-900 font-mono-tabular mt-0.5">
                {(typeof analysis.totalRespondents === "number" &&
                analysis.totalRespondents > 0
                  ? analysis.totalRespondents
                  : analysis.totalWordsRaw
                ).toLocaleString("pt-BR")}
              </div>
            </div>
            <div className="border-l border-slate-200 pl-4">
              <div className="text-xs text-slate-500">Palavras nas Respostas</div>
              <div className="text-xl font-bold text-slate-700 font-mono-tabular mt-0.5">
                {analysis.totalWordsRaw.toLocaleString("pt-BR")}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Sinônimos Fundidos</div>
              <div className="text-xl font-bold text-indigo-700 font-mono-tabular mt-0.5">
                +{totalMergedSynonymsCount.toLocaleString("pt-BR")}
              </div>
            </div>
            <div className="border-l border-slate-200 pl-4">
              <div className="text-xs text-slate-500">Termos na Nuvem</div>
              <div className="text-xl font-bold text-slate-900 font-mono-tabular mt-0.5">
                {analysis.clusters.length}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Saved Word Cloud */}
      <WordCloudCanvas
        clusters={analysis.clusters}
        design={effectiveDesign}
        selectedClusterId={selectedClusterId}
        onSelectCluster={setSelectedClusterId}
        isLoadingAi={false}
        liveTraces={[]}
      />

      {/* Read-Only Term Inspector & Strategic Report */}
      <SynonymClusterInspector
        clusters={analysis.clusters}
        selectedClusterId={selectedClusterId}
        onSelectCluster={setSelectedClusterId}
        onMergeClusters={() => undefined}
        onRemoveAsConnector={() => undefined}
        onRenameCanonical={() => undefined}
        onDeepDiveCluster={async () => undefined}
        isDeepDivingCluster={false}
        analyticalReport={analysis.analyticalReport}
        step1Reflection={analysis.step1Reflection ?? null}
        interactionTraces={[]}
        sourceMode={analysis.sourceMode || "antigravity-sandbox"}
        readOnly={true}
      />
    </div>
  );
};
