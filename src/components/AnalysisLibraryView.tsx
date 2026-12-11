import React, { useMemo, useState } from "react";
import { SavedAnalysisSummary } from "../utils/analysisExport";
import { AuthenticatedUser } from "./AuthGateScreen";
import {
  AlertCircle,
  BookOpen,
  Check,
  Cloud,
  Database,
  Eye,
  FolderOpen,
  Globe,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  Users,
} from "lucide-react";

type ScopeFilter = "all" | "team" | "mine";
type SortOption = "newest" | "oldest" | "respondents" | "title";

interface AnalysisLibraryViewProps {
  summaries: SavedAnalysisSummary[];
  isLoading: boolean;
  errorMsg: string | null;
  storageBackend: "firestore" | "sqlite";
  currentUser: AuthenticatedUser;
  openingAnalysisId: string | null;
  onRefresh: () => void;
  onNewAnalysis: () => void;
  onViewAnalysis: (id: string) => void;
  onEditAnalysis: (id: string) => void;
  onDeleteAnalysis: (id: string) => Promise<void>;
}

export const AnalysisLibraryView: React.FC<AnalysisLibraryViewProps> = ({
  summaries,
  isLoading,
  errorMsg,
  storageBackend,
  currentUser,
  openingAnalysisId,
  onRefresh,
  onNewAnalysis,
  onViewAnalysis,
  onEditAnalysis,
  onDeleteAnalysis,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = summaries.filter((item) => {
      if (scopeFilter === "team" && item.visibility !== "team") return false;
      if (scopeFilter === "mine" && item.authorId !== currentUser.id)
        return false;

      if (!q) return true;

      const haystack = [
        item.title,
        item.surveyQuestion,
        item.executiveSummary,
        item.sourceLabel,
        item.authorName,
        ...(item.tags || []),
        ...(item.topTerms || []).map((t) => t.canonical),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });

    return filtered.sort((a, b) => {
      if (sortBy === "oldest") {
        return String(a.updatedAt || "").localeCompare(String(b.updatedAt || ""));
      }
      if (sortBy === "respondents") {
        const respA = a.totalRespondents ?? a.totalWordsRaw ?? 0;
        const respB = b.totalRespondents ?? b.totalWordsRaw ?? 0;
        return respB - respA;
      }
      if (sortBy === "title") {
        return a.title.localeCompare(b.title, "pt-BR");
      }
      return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
    });
  }, [summaries, searchQuery, scopeFilter, sortBy, currentUser.id]);

  const handleCopyShareLink = async (id: string) => {
    const url = `${window.location.origin}/?analise=${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteAnalysis(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="border-b border-slate-200 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 font-medium text-indigo-700">
              <BookOpen className="w-3.5 h-3.5" />
              Acervo Compartilhado
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                storageBackend === "firestore"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-amber-50 border-amber-200 text-amber-800"
              }`}
            >
              {storageBackend === "firestore" ? (
                <>
                  <Cloud className="w-3 h-3" />
                  Firestore Cloud
                </>
              ) : (
                <>
                  <Database className="w-3 h-3" />
                  SQLite Local
                </>
              )}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {summaries.length}{" "}
              {summaries.length === 1 ? "análise salva" : "análises salvas"}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Biblioteca de Análises da Equipe
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
            Consulte análises salvas por qualquer usuário autenticado, explore a
            nuvem interativa e o relatório estratégico, ou copie o link direto
            para compartilhar com a equipe.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            Atualizar
          </button>

          <button
            type="button"
            onClick={onNewAnalysis}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            Nova Análise no Estúdio
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="border border-red-200 bg-red-50 text-red-900 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Search, Scope Filter & Sort Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por título, pergunta da pesquisa, palavra-chave, autor ou tag..."
            aria-label="Buscar análises na biblioteca"
            className="w-full pl-9 pr-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Filtrar por visibilidade"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
          >
            {(
              [
                { id: "all", label: "Todas" },
                { id: "team", label: "Equipe" },
                { id: "mine", label: "Minhas" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScopeFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  scopeFilter === tab.id
                    ? "bg-white text-indigo-700 shadow-xs font-semibold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Ordenar análises"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="px-3 py-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          >
            <option value="newest">Mais recentes</option>
            <option value="oldest">Mais antigas</option>
            <option value="respondents">Mais respondentes</option>
            <option value="title">Título (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Library Grid */}
      {isLoading && summaries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-xs text-slate-500">
          Carregando biblioteca de análises...
        </div>
      ) : filteredSummaries.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mx-auto">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900">
              {summaries.length === 0
                ? "Nenhuma análise salva na Biblioteca ainda"
                : "Nenhuma análise encontrada para esse filtro"}
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {summaries.length === 0
                ? "Execute uma análise no Estúdio e clique em “Salvar na Biblioteca” para que toda a equipe possa consultar depois."
                : "Tente limpar a busca ou alternar o filtro para “Todas”."}
            </p>
          </div>
          {summaries.length === 0 && (
            <button
              type="button"
              onClick={onNewAnalysis}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              Ir para o Estúdio
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredSummaries.map((item) => {
            const canModify =
              currentUser.role === "admin" || item.authorId === currentUser.id;
            const isOpening = openingAnalysisId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;
            const isDeleting = deletingId === item.id;

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-indigo-200 hover:shadow-xs transition-all"
              >
                <div className="space-y-3">
                  {/* Top Row: Visibility + Counts */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                        item.visibility === "private"
                          ? "bg-slate-100 border-slate-200 text-slate-700"
                          : "bg-indigo-50 border-indigo-200 text-indigo-800"
                      }`}
                    >
                      {item.visibility === "private" ? (
                        <>
                          <Lock className="w-3 h-3" />
                          Privada
                        </>
                      ) : (
                        <>
                          <Globe className="w-3 h-3" />
                          Equipe
                        </>
                      )}
                    </span>

                    <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-slate-500">
                      {typeof item.totalRespondents === "number" &&
                        item.totalRespondents > 0 && (
                          <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                            <Users className="w-3 h-3 text-slate-400" />
                            {item.totalRespondents.toLocaleString("pt-BR")} resp.
                          </span>
                        )}
                      <span className="bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                        {item.clusterCount} termos
                      </span>
                    </div>
                  </div>

                  {/* Title & Author */}
                  <div>
                    <h2 className="text-base font-bold text-slate-900 leading-snug line-clamp-2">
                      {item.title}
                    </h2>
                    <div className="mt-1 text-[11px] text-slate-500">
                      Por <strong className="text-slate-700">{item.authorName}</strong>{" "}
                      · {new Date(item.updatedAt).toLocaleString("pt-BR")}
                    </div>
                  </div>

                  {/* Survey Question */}
                  {item.surveyQuestion && (
                    <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Pergunta da Pesquisa
                      </div>
                      <p className="text-xs text-slate-800 font-medium line-clamp-2 mt-0.5">
                        “{item.surveyQuestion}”
                      </p>
                    </div>
                  )}

                  {/* Executive Summary */}
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {item.executiveSummary}
                  </p>

                  {/* Top Terms Pills */}
                  {item.topTerms && item.topTerms.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.topTerms.slice(0, 5).map((term, idx) => (
                        <span
                          key={`${term.canonical}-${idx}`}
                          className="px-2 py-0.5 rounded-md bg-indigo-50/70 border border-indigo-100 text-indigo-900 text-[11px] font-medium"
                        >
                          {term.canonical}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Tags */}
                  {item.tags && item.tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                      {item.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Card Action Footer */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  {isConfirmingDelete ? (
                    <div className="flex items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-lg px-2.5 py-2">
                      <span className="text-[11px] font-medium text-red-900">
                        Excluir análise?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(item.id)}
                          disabled={isDeleting}
                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded disabled:opacity-50"
                        >
                          {isDeleting ? "Excluindo..." : "Confirmar"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={isDeleting}
                          className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onViewAnalysis(item.id)}
                        disabled={isOpening}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {isOpening ? "Abrindo..." : "Visualizar"}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyShareLink(item.id)}
                        title="Copiar link direto para compartilhar com a equipe"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3.5 h-3.5" />
                            <span>Link</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditAnalysis(item.id)}
                        disabled={isOpening}
                        title="Abrir no Estúdio para editar ou derivar"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        Estúdio
                      </button>

                      {canModify && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          title="Excluir análise salva"
                          aria-label={`Excluir ${item.title}`}
                          className="inline-flex items-center justify-center p-1.5 text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
